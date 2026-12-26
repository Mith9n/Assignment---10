"use client";

export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en">
      <body style={{ fontFamily: "system-ui, sans-serif", background: "#f6f7f1", color: "#14231c" }}>
        <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 12, padding: 24, textAlign: "center" }}>
          <p style={{ fontSize: 56, fontWeight: 700, color: "#1d6b48", margin: 0 }}>500</p>
          <h1 style={{ fontSize: 24, margin: 0 }}>Something went wrong</h1>
          <p style={{ color: "#5c6b62", maxWidth: 420 }}>
            The application could not load. Please refresh the page or try again shortly.
          </p>
          <button
            onClick={reset}
            style={{ marginTop: 8, padding: "10px 20px", borderRadius: 999, border: "none", background: "#1d6b48", color: "#fff", fontWeight: 600, cursor: "pointer" }}
          >
            Try Again
          </button>
        </div>
      </body>
    </html>
  );
}
