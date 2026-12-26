export const metadata = { title: "Terms and Conditions — Binly" };

export default function TermsPage() {
  const sections = [
    { h: "Using Binly", p: "You must provide accurate information when you register and when you request a pickup. You are responsible for the waste you submit for collection." },
    { h: "Collection requests", p: "Estimated fees are based on the weights you enter. The final fee is calculated from the actual weights recorded by the operator at pickup." },
    { h: "Accepted waste", p: "Only waste from the categories listed on the platform is accepted. Hazardous or illegal items must not be submitted for collection." },
    { h: "Payments", p: "You must pay the final fee after collection. A request is marked as paid only after our server verifies the payment with the payment gateway." },
    { h: "Cancellations and rejections", p: "Customers may cancel requests before collection starts. Admin may reject a request with a reason." },
    { h: "Accounts", p: "Keep your login details private. Accounts may be deactivated for misuse. Operators and admins are managed by Binly." },
  ];
  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-14 sm:px-6 lg:px-8">
      <h1 className="font-heading text-4xl font-semibold">Terms and Conditions</h1>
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
