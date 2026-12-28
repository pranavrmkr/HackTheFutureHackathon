import { createBrief } from "./briefs.js";
import { applyAnalysis } from "./analysis.js";
import { inferAnswers, setAnswer, addFollowUp } from "./interview.js";

export function demoBrief() {
  const brief = createBrief();
  brief.title = "Spoke · City bike rentals";
  brief.text =
    "Build a responsive website for hourly bike rentals. Pages: Fleet, Book a bike, My bookings and Help. Use navy and ivory as the brand colours.\n\nCustomers reserve a bike and pay online with cards or UPI via Razorpay. No extra fees. Send email notifications for bookings and cancellations. Staff need a dashboard for returns.\n\nBudget INR 85,000. Launch in 10 business days. The operations manager will sign off.";
  applyAnalysis(brief);
  const tree = inferAnswers(brief);
  const answers = {
    logo: "Provided",
    typography: "Designer chooses",
    content: "Materials ready",
    cms: "No",
    forms: "No",
    seo: "Basic SEO",
    hosting: "Existing hosting",
    hostReady: "Yes",
    domain: "Existing domain",
    dnsReady: "Yes",
    refunds: "Yes",
    refundType: "Full and partial",
    gatewayReady: "No",
    alerts: ["Email"],
    events: "Booking confirmed or cancelled",
    dashboard: ["Staff"],
    roles: "No",
    reports: ["Overview", "Live updates"],
    baseHours: 52,
    people: 2,
    hours: 6,
    rate: 600,
    overhead: 5000,
  };
  for (const [id, value] of Object.entries(answers)) setAnswer(tree, id, value);
  addFollowUp(
    tree,
    "dashboard",
    "How should staff record a late return when another rider is waiting?",
  );
  return brief;
}
