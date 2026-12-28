export default function HomePage() {
  const fieldStyle: React.CSSProperties = {
    display: "flex",
    flexDirection: "column",
    gap: "0.35rem",
    marginBottom: "1rem",
    fontWeight: 500,
  };

  const inputStyle: React.CSSProperties = {
    padding: "0.6rem 0.75rem",
    border: "1px solid #ccc",
    borderRadius: "6px",
    fontSize: "1rem",
    fontWeight: 400,
  };

  return (
    <main style={{ maxWidth: "560px", margin: "0 auto", background: "#fff", padding: "2rem", borderRadius: "10px", boxShadow: "0 1px 4px rgba(0,0,0,0.08)" }}>
      <h1 style={{ marginTop: 0 }}>EnquirySuite Next.js Test Form</h1>
      <p style={{ color: "#555", marginBottom: "1.5rem" }}>
        Fill in the form below and press Send to test the <code>/api/lead</code> integration.
      </p>

      <form action="/api/lead" method="post" encType="multipart/form-data">
        <input type="hidden" name="_form" value="Quote request" />

        <label style={fieldStyle}>
          Full name
          <input type="text" name="name" required style={inputStyle} />
        </label>

        <label style={fieldStyle}>
          Phone
          <input type="tel" name="phone" style={inputStyle} />
        </label>

        <label style={fieldStyle}>
          Email
          <input type="email" name="email" required style={inputStyle} />
        </label>

        <label style={fieldStyle}>
          Your suburb
          <input type="text" name="Suburb" style={inputStyle} />
        </label>

        <fieldset style={{ border: "1px solid #ccc", borderRadius: "6px", padding: "0.75rem 1rem", marginBottom: "1rem" }}>
          <legend style={{ fontWeight: 500, padding: "0 0.25rem" }}>Which services?</legend>
          <div style={{ display: "flex", gap: "1rem", flexWrap: "wrap" }}>
            <label style={{ display: "flex", alignItems: "center", gap: "0.35rem" }}>
              <input type="checkbox" name="Services" value="Gas" /> Gas
            </label>
            <label style={{ display: "flex", alignItems: "center", gap: "0.35rem" }}>
              <input type="checkbox" name="Services" value="Water" /> Water
            </label>
            <label style={{ display: "flex", alignItems: "center", gap: "0.35rem" }}>
              <input type="checkbox" name="Services" value="Heating" /> Heating
            </label>
          </div>
        </fieldset>

        <label style={fieldStyle}>
          Message
          <textarea name="message" rows={4} style={inputStyle} />
        </label>

        <label style={fieldStyle}>
          Attachments (optional, max 5 files / 4 MB total)
          <input type="file" name="Files" accept=".pdf,.jpg,.jpeg,.png,.heic,.docx" multiple />
        </label>

        <input name="_gotcha" tabIndex={-1} autoComplete="off" aria-hidden="true" style={{ position: "absolute", left: -9999 }} />
        <script src="https://enquirysuite.com/v1/form.js" async></script>

        <button
          type="submit"
          style={{
            background: "#111",
            color: "#fff",
            border: "none",
            borderRadius: "6px",
            padding: "0.75rem 1.5rem",
            fontSize: "1rem",
            fontWeight: 600,
            cursor: "pointer",
            width: "100%",
          }}
        >
          Send enquiry
        </button>
      </form>
    </main>
  );
}
