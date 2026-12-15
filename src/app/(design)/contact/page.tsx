import type { Metadata } from "next";
import DemoPage from "@/components/perfx/BookDemo";
import { ContactForm } from "./contact-form";

export const metadata: Metadata = { title: "Contact · PerfX", description: "Book a demo, apply for a pilot or ask us anything." };

export default async function ContactPage({ searchParams }: PageProps<"/contact">) {
  const { topic } = await searchParams;
  // Design from the PerfX book-a-demo page; the real contact form (server action) sits in its booking slot.
  return <DemoPage bookingForm={<ContactForm topic={typeof topic === "string" ? topic : "demo"} />} />;
}
