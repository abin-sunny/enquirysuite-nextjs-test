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
    fontFamily: "inherit",
  };

  const fieldsetStyle: React.CSSProperties = {
    border: "1px solid #ccc",
    borderRadius: "6px",
    padding: "0.75rem 1rem",
    marginBottom: "1rem",
  };

  const legendStyle: React.CSSProperties = {
    fontWeight: 500,
    padding: "0 0.25rem",
  };

  const groupRowStyle: React.CSSProperties = {
    display: "flex",
    gap: "1rem",
    flexWrap: "wrap",
  };

  const choiceLabelStyle: React.CSSProperties = {
    display: "flex",
    alignItems: "center",
    gap: "0.35rem",
    fontWeight: 400,
  };

  return (
    <main style={{ maxWidth: "640px", margin: "0 auto", background: "#fff", padding: "2rem", borderRadius: "10px", boxShadow: "0 1px 4px rgba(0,0,0,0.08)" }}>
      <h1 style={{ marginTop: 0 }}>EnquirySuite Next.js Test Form</h1>
      <p style={{ color: "#555", marginBottom: "1.5rem" }}>
        Fill in the form below and press Send to test all HTML form element types with EnquirySuite.
      </p>

      <style>{`
        p[data-atz-message] {
          margin: 1rem 0 0;
          padding: 0.75rem 1rem;
          border-radius: 6px;
          font-size: 0.95rem;
          font-weight: 500;
        }
        p[data-atz-message][data-state="sent"] {
          background: #ecfdf5;
          color: #065f46;
          border: 1px solid #a7f3d0;
        }
        p[data-atz-message][data-state="error"] {
          background: #fef2f2;
          color: #991b1b;
          border: 1px solid #fecaca;
        }
      `}</style>

      <form action="https://enquirysuite.com/v1/f/9hwei7sj45m4ysn6gm8w" method="post" encType="multipart/form-data">
        <input type="hidden" name="_form" value="Full test form" />

        <label style={fieldStyle}>
          Full name
          <input type="text" name="name" required style={inputStyle} />
        </label>

        <label style={fieldStyle}>
          Email
          <input type="email" name="email" required style={inputStyle} />
        </label>

        <label style={fieldStyle}>
          Phone
          <input type="tel" name="phone" style={inputStyle} />
        </label>

        <label style={fieldStyle}>
          Website
          <input type="url" name="Website" placeholder="https://example.com" style={inputStyle} />
        </label>

        <label style={fieldStyle}>
          Your suburb
          <input type="text" name="Suburb" list="suburb-suggestions" style={inputStyle} />
          <datalist id="suburb-suggestions">
            <option value="Altona" />
            <option value="Werribee" />
            <option value="Point Cook" />
            <option value="Williamstown" />
            <option value="Footscray" />
          </datalist>
        </label>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1rem" }}>
          <label style={fieldStyle}>
            Preferred date
            <input type="date" name="Preferred date" style={inputStyle} />
          </label>

          <label style={fieldStyle}>
            Preferred time
            <input type="time" name="Preferred time" style={inputStyle} />
          </label>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1rem" }}>
          <label style={fieldStyle}>
            Start month
            <input type="month" name="Start month" style={inputStyle} />
          </label>

          <label style={fieldStyle}>
            Number of rooms
            <input type="number" name="Number of rooms" min={1} max={50} style={inputStyle} />
          </label>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1rem" }}>
          <label style={fieldStyle}>
            Budget estimate (1–10)
            <input type="range" name="Budget estimate" min={1} max={10} defaultValue={5} />
          </label>

          <label style={fieldStyle}>
            Preferred colour
            <input type="color" name="Preferred colour" defaultValue="#111111" style={{ ...inputStyle, padding: "0.2rem", height: "2.5rem" }} />
          </label>
        </div>

        <label style={fieldStyle}>
          Property type
          <select name="Property type" defaultValue="" style={inputStyle}>
            <option value="" disabled>Select an option</option>
            <option value="House">House</option>
            <option value="Apartment">Apartment</option>
            <option value="Commercial">Commercial</option>
            <option value="Industrial">Industrial</option>
          </select>
        </label>

        <label style={fieldStyle}>
          Areas to inspect (hold Ctrl/Cmd to select multiple)
          <select name="Areas to inspect" multiple size={4} style={inputStyle}>
            <option value="Kitchen">Kitchen</option>
            <option value="Bathroom">Bathroom</option>
            <option value="Living room">Living room</option>
            <option value="Roof">Roof</option>
          </select>
        </label>

        <fieldset style={fieldsetStyle}>
          <legend style={legendStyle}>Urgency</legend>
          <div style={groupRowStyle}>
            <label style={choiceLabelStyle}>
              <input type="radio" name="Urgency" value="Low" /> Low
            </label>
            <label style={choiceLabelStyle}>
              <input type="radio" name="Urgency" value="Medium" /> Medium
            </label>
            <label style={choiceLabelStyle}>
              <input type="radio" name="Urgency" value="High" /> High
            </label>
          </div>
        </fieldset>

        <fieldset style={fieldsetStyle}>
          <legend style={legendStyle}>Which services?</legend>
          <div style={groupRowStyle}>
            <label style={choiceLabelStyle}>
              <input type="checkbox" name="Services" value="Gas" /> Gas
            </label>
            <label style={choiceLabelStyle}>
              <input type="checkbox" name="Services" value="Water" /> Water
            </label>
            <label style={choiceLabelStyle}>
              <input type="checkbox" name="Services" value="Heating" /> Heating
            </label>
          </div>
        </fieldset>

        <label style={{ ...choiceLabelStyle, marginBottom: "1rem" }}>
          <input type="checkbox" name="Agree to callback" value="Yes" /> Agree to callback
        </label>

        <label style={fieldStyle}>
          Message
          <textarea name="message" rows={4} style={inputStyle} />
        </label>

        <label style={fieldStyle}>
          Attachments (optional — PDF, JPG, PNG, HEIC, or Word .docx; up to 5 files, 4 MB total)
          <input type="file" name="Files" accept=".pdf,.jpg,.jpeg,.png,.heic,.docx" multiple style={inputStyle} />
        </label>

        <input name="_gotcha" tabIndex={-1} autoComplete="off" aria-hidden="true" style={{ position: "absolute", left: -9999 }} />

        <div style={{ display: "flex", gap: "0.75rem" }}>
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
              flex: 1,
            }}
          >
            Send enquiry
          </button>
          <button
            type="reset"
            style={{
              background: "#fff",
              color: "#111",
              border: "1px solid #ccc",
              borderRadius: "6px",
              padding: "0.75rem 1.25rem",
              fontSize: "1rem",
              fontWeight: 500,
              cursor: "pointer",
            }}
          >
            Reset
          </button>
        </div>

        <p data-atz-message hidden></p>
      </form>
      <script src="https://enquirysuite.com/v1/form.js" async></script>
    </main>
  );
}
