import type { Metadata } from "next";
import { ContactForm } from "@/components/contact/ContactForm";
import { Eyebrow } from "@/components/ui/Badge";

export const metadata: Metadata = {
  title: "Contact HomeAtlas",
  description: "Reach HomeAtlas about buying, selling or renting in the GTA. Send us a message and our team will get back to you.",
  alternates: { canonical: "/contact" },
};

export default function ContactPage() {
  return (
    <>
      <section className="bg-navy py-16">
        <div className="container-page">
          <Eyebrow>Get in touch</Eyebrow>
          <h1 className="mt-3 text-display text-white">Contact HomeAtlas</h1>
          <p className="mt-4 max-w-2xl text-body text-white/70">
            We&apos;d love to hear from you. Send us a message about buying, selling, renting or our services, and
            our team will get back to you.
          </p>
        </div>
      </section>

      <section className="container-page max-w-5xl py-14">
        <ContactForm />
      </section>
    </>
  );
}
