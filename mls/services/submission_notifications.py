"""
Email a listing submitter when a reviewer decides on their submission (scope #2d).
"""
import logging

from django.conf import settings
from django.core.mail import send_mail

from backend.email_layout import button, details, greeting_for, paragraph, quote, render_email, small

from mls.models import ListingSubmission

logger = logging.getLogger(__name__)

Status = ListingSubmission.Status

# Subject line and opening sentence per decision. Statuses missing here
# (draft, submitted) are the submitter's own actions: no email. Withdrawn is
# staff acting on the owner's withdrawal request.
DECISION_COPY = {
    Status.UNDER_REVIEW: (
        "We're reviewing your listing",
        "Our team has started reviewing your listing. We'll email you again once we've decided.",
    ),
    Status.NEEDS_CHANGES: (
        "Your listing needs a few changes",
        "Our team reviewed your listing and needs a few changes before it can be published.",
    ),
    Status.APPROVED: (
        "Your listing is live",
        "Good news: your listing has been approved and is now published on our site.",
    ),
    Status.REJECTED: (
        "An update on your listing",
        "Thank you for your submission. After review, we're unable to publish this listing.",
    ),
    Status.WITHDRAWN: (
        "Your listing has been deactivated",
        "As you requested, we've deactivated your listing. It is no longer shown on our site.",
    ),
}


def _public_url(submission: ListingSubmission) -> str:
    base = str(getattr(settings, "FRONTEND_URL", "") or "").rstrip("/")
    if not base:
        return ""
    if submission.status == Status.APPROVED:
        if submission.purpose == ListingSubmission.Purpose.ASSIGNMENT:
            return f"{base}/property/assignment-{submission.pk}"
        return ""
    # Anything the owner has to act on is edited from their account.
    return f"{base}/watched?tab=listings"


def build_decision_email(submission: ListingSubmission) -> tuple[str, str] | None:
    """(subject, body) for the submission's current status, or None when no email applies."""
    copy = DECISION_COPY.get(submission.status)
    if not copy:
        return None
    subject, opening = copy
    title = submission.project_name or submission.address_line_1
    lines = [
        f"Hi {submission.contact_name or 'there'},",
        "",
        opening,
        "",
        f"Listing: {title}, {submission.city}",
    ]
    note = (submission.review_note or "").strip()
    if note:
        lines += ["", "Note from our team:", note]
    url = _public_url(submission)
    if url:
        lines += ["", f"View it here: {url}"]
    lines += ["", "If you have questions, just reply to this email."]
    return f"{subject}: {title}", "\n".join(lines)


# Button wording per decision, when there is a page to open.
DECISION_BUTTON = {
    Status.APPROVED: "View your listing",
    Status.NEEDS_CHANGES: "Make the changes",
}


def build_decision_email_html(submission: ListingSubmission) -> str | None:
    """The decision email in the shared HomeAtlas layout (same content as the text)."""
    copy = DECISION_COPY.get(submission.status)
    if not copy:
        return None
    subject, opening = copy
    title = submission.project_name or submission.address_line_1
    url = _public_url(submission)
    note = (submission.review_note or "").strip()
    return render_email(
        eyebrow="Your listing",
        heading=subject,
        greeting=greeting_for(submission.contact_name),
        preheader=opening,
        blocks=[
            paragraph(opening),
            details([("Listing", f"{title}, {submission.city}")]),
            quote(note, "Note from our team") if note else None,
            button(DECISION_BUTTON.get(submission.status, "Open my listings"), url) if url else None,
            small("Questions? Just reply to this email."),
        ],
    )


def send_submission_decision_email(submission: ListingSubmission) -> bool:
    """Best-effort email to the submitter. Never raises; returns whether it sent."""
    message = build_decision_email(submission)
    recipient = (submission.contact_email or "").strip()
    if not message or not recipient:
        return False
    subject, body = message
    try:
        send_mail(
            subject=subject,
            message=body,
            from_email=settings.DEFAULT_FROM_EMAIL,
            recipient_list=[recipient],
            fail_silently=False,
            html_message=build_decision_email_html(submission),
        )
        return True
    except Exception:
        logger.exception("send_submission_decision_email failed for submission %s", submission.pk)
        return False


def build_withdrawal_request_email(submission: ListingSubmission) -> tuple[str, str]:
    """(subject, body) telling the team an owner asked to withdraw a listing."""
    title = submission.project_name or submission.address_line_1
    base = str(getattr(settings, "FRONTEND_URL", "") or "").rstrip("/")
    lines = [
        f"{submission.contact_name or 'An owner'} asked us to withdraw their listing.",
        "",
        f"Listing: {title}, {submission.city}",
        f"Type: {submission.get_purpose_display()} · Status: {submission.get_status_display()}",
        f"Submission ID: {submission.pk}",
        f"Contact: {submission.contact_email} · {submission.contact_phone}",
    ]
    reason = (submission.withdrawal_reason or "").strip()
    if reason:
        lines += ["", "Their reason:", reason]
    lines += [
        "",
        "Nothing has changed yet: the listing stays as it is until you act.",
        "Deactivate it within 24 hours (Withdraw in the Studio), or contact the owner if there are concerns.",
    ]
    if base:
        lines += ["", f"Open it in the Studio: {base}/studio/assignments/{submission.pk}"]
    return f"Withdrawal request: {title}", "\n".join(lines)


def build_withdrawal_request_email_html(submission: ListingSubmission) -> str:
    """The team notice in the shared HomeAtlas layout (same content as the text)."""
    title = submission.project_name or submission.address_line_1
    base = str(getattr(settings, "FRONTEND_URL", "") or "").rstrip("/")
    reason = (submission.withdrawal_reason or "").strip()
    return render_email(
        eyebrow="Team notice",
        heading="Withdrawal request",
        preheader=f"{submission.contact_name or 'An owner'} asked us to withdraw {title}.",
        blocks=[
            paragraph(f"{submission.contact_name or 'An owner'} asked us to withdraw their listing."),
            details([
                ("Listing", f"{title}, {submission.city}"),
                ("Type", submission.get_purpose_display()),
                ("Status", submission.get_status_display()),
                ("Submission ID", str(submission.pk)),
                ("Email", submission.contact_email, f"mailto:{submission.contact_email}" if submission.contact_email else ""),
                ("Phone", submission.contact_phone),
            ]),
            quote(reason, "Their reason") if reason else None,
            paragraph(
                "Nothing has changed yet: the listing stays as it is until you act. Deactivate it "
                "within 24 hours (Withdraw in the Studio), or contact the owner if there are concerns."
            ),
            button("Open in the Studio", f"{base}/studio/assignments/{submission.pk}") if base else None,
        ],
    )


def notify_withdrawal_request(submission: ListingSubmission, *, user=None) -> bool:
    """Best-effort: email the team inbox and note it in the CRM. Never raises."""
    sent = False
    to = (getattr(settings, "REALTOR_INBOX_EMAIL", "") or "").strip()
    if to:
        subject, body = build_withdrawal_request_email(submission)
        try:
            send_mail(
                subject=subject,
                message=body,
                from_email=settings.DEFAULT_FROM_EMAIL,
                recipient_list=[to],
                fail_silently=False,
                html_message=build_withdrawal_request_email_html(submission),
            )
            sent = True
        except Exception:
            logger.exception("notify_withdrawal_request email failed for submission %s", submission.pk)
    else:
        logger.info("Withdrawal request email skipped: REALTOR_INBOX_EMAIL not set")
    if submission.purpose == ListingSubmission.Purpose.ASSIGNMENT:
        try:
            from mls.services.lead_ghl import push_lead_to_ghl

            parts = (submission.contact_name or "").split(" ", 1)
            push_lead_to_ghl(
                email=submission.contact_email,
                first_name=parts[0] if parts else "",
                last_name=parts[1] if len(parts) > 1 else "",
                phone=submission.contact_phone,
                source="assignment-withdrawal-request",
                tags=["assignment-withdrawal-request"],
                note=build_withdrawal_request_email(submission)[1],
                user=user,
            )
        except Exception:
            logger.exception("notify_withdrawal_request CRM note failed for submission %s", submission.pk)
    return sent


# --------------------------------------------------------------------------- #
# Withdrawal: what the owner is told at each step                              #
# --------------------------------------------------------------------------- #

# kind -> (subject, heading, opening, preheader)
WITHDRAWAL_OWNER_COPY = {
    "received": (
        "We received your withdrawal request",
        "We received your withdrawal request",
        "Thanks for letting us know. Our team will deactivate this listing within 24 hours, "
        "or contact you first if there are any concerns. Until then it stays as it is.",
        "We'll deactivate your listing within 24 hours.",
    ),
    "dismissed": (
        "Your listing is staying up",
        "Your listing is staying up",
        "Our team reviewed your withdrawal request and your listing stays as it is. If you still "
        "want it taken down, reply to this email or request a withdrawal again from your account.",
        "Your withdrawal request was closed and your listing stays as it is.",
    ),
    "archived": (
        "Your listing has been taken off the site",
        "Your listing has been taken off the site",
        "As you requested, we've taken your listing off our site. It is no longer shown to buyers.",
        "Your listing is no longer shown on HomeAtlas.",
    ),
}


def _listing_title(submission: ListingSubmission) -> str:
    return submission.project_name or submission.address_line_1


def build_owner_withdrawal_email(submission: ListingSubmission, kind: str) -> tuple[str, str, str]:
    """(subject, text, html) telling the owner where their withdrawal stands."""
    subject, heading, opening, preheader = WITHDRAWAL_OWNER_COPY[kind]
    title = _listing_title(submission)
    base = str(getattr(settings, "FRONTEND_URL", "") or "").rstrip("/")
    mine = f"{base}/watched?tab=listings" if base else ""
    reason = (submission.withdrawal_reason or "").strip() if kind == "received" else ""

    lines = [f"Hi {submission.contact_name or 'there'},", "", opening, "", f"Listing: {title}, {submission.city}"]
    if reason:
        lines += ["", "Your reason:", reason]
    if mine:
        lines += ["", f"Your listings: {mine}"]
    lines += ["", "If you have questions, just reply to this email."]

    html = render_email(
        eyebrow="Your listing",
        heading=heading,
        greeting=greeting_for(submission.contact_name),
        preheader=preheader,
        blocks=[
            paragraph(opening),
            details([("Listing", f"{title}, {submission.city}")]),
            quote(reason, "Your reason") if reason else None,
            button("Open my listings", mine) if mine else None,
            small(
                "Changed your mind? Cancel the request from your listings before we act on it."
                if kind == "received"
                else "Questions? Just reply to this email."
            ),
        ],
    )
    return f"{subject}: {title}", "\n".join(lines), html


def send_owner_withdrawal_email(submission: ListingSubmission, kind: str) -> bool:
    """Best-effort email to the owner. Never raises; returns whether it sent."""
    recipient = (submission.contact_email or "").strip()
    if not recipient:
        return False
    subject, body, html = build_owner_withdrawal_email(submission, kind)
    try:
        send_mail(
            subject=subject,
            message=body,
            from_email=settings.DEFAULT_FROM_EMAIL,
            recipient_list=[recipient],
            fail_silently=False,
            html_message=html,
        )
        return True
    except Exception:
        logger.exception("Owner withdrawal email (%s) failed for submission %s", kind, submission.pk)
        return False


def notify_withdrawal_cancelled(submission: ListingSubmission) -> bool:
    """Tell the team inbox the owner took back their request, so nobody acts on it."""
    to = (getattr(settings, "REALTOR_INBOX_EMAIL", "") or "").strip()
    if not to:
        return False
    title = _listing_title(submission)
    base = str(getattr(settings, "FRONTEND_URL", "") or "").rstrip("/")
    studio = f"{base}/studio/assignments/{submission.pk}" if base else ""
    owner = submission.contact_name or "The owner"
    body = "\n".join(
        [
            f"{owner} cancelled their withdrawal request. No action is needed: the listing stays as it is.",
            "",
            f"Listing: {title}, {submission.city}",
            f"Submission ID: {submission.pk}",
        ]
        + (["", f"Open it in the Studio: {studio}"] if studio else [])
    )
    html = render_email(
        eyebrow="Team notice",
        heading="Withdrawal request cancelled",
        preheader=f"{owner} cancelled their withdrawal request for {title}.",
        blocks=[
            paragraph(f"{owner} cancelled their withdrawal request. No action is needed: the listing stays as it is."),
            details([("Listing", f"{title}, {submission.city}"), ("Submission ID", str(submission.pk))]),
            button("Open in the Studio", studio) if studio else None,
        ],
    )
    try:
        send_mail(
            subject=f"Withdrawal cancelled: {title}",
            message=body,
            from_email=settings.DEFAULT_FROM_EMAIL,
            recipient_list=[to],
            fail_silently=False,
            html_message=html,
        )
        return True
    except Exception:
        logger.exception("Withdrawal-cancelled email failed for submission %s", submission.pk)
        return False
