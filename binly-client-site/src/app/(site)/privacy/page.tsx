export const metadata = { title: "Privacy Policy — Binly" };

export default function PrivacyPage() {
  const sections = [
    {
      h: "Information we collect",
      p: "We collect your name, email address, phone number, pickup addresses and details of your collection requests when you register and use Binly.",
    },
    {
      h: "How we use your information",
      p: "We use your data to create and manage collection requests, assign operators, process payments, send in-app notifications, and show your recycling history.",
    },
    {
      h: "Payments",
      p: "Payments are processed by our payment gateway partner. Card details are never stored on Binly servers. We store only the transaction reference, amount and status after server-side verification.",
    },
    {
      h: "Data sharing",
      p: "Your pickup address and contact details are shared only with the operator assigned to your request and with our admin team. We do not sell your data.",
    },
    {
      h: "Data security",
      p: "Passwords are stored using secure hashing. Access to dashboards and backend endpoints is protected by role-based authorization.",
    },
    {
      h: "Your choices",
      p: "You can update your profile details at any time from your dashboard. Contact us at hello@binly.app for any privacy request.",
    },
  ];
  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-14 sm:px-6 lg:px-8">
      <h1 className="font-heading text-4xl font-semibold">Privacy Policy</h1>
      <div className="mt-8 space-y-7">
        {sections.map((s) => (
          <section key={s.h}>
            <h2 className="font-heading text-xl font-semibold">{s.h}</h2>
            <p className="mt-2 leading-relaxed text-muted-foreground">{s.p}</p>
          </section>
        ))}
      </div>
    </div>
  );
}
