// Send OTP Email using Brevo HTTP API (works on Render free plan)
const sendOtpEmail = async (email, otp, purpose) => {
  try {
    const subject =
      purpose === "registration"
        ? "Verify your taskOra account"
        : "Reset your taskOra password";

    const message =
      purpose === "registration"
        ? "Use the otp below to verify your taskOra Account"
        : "Use the otp below to reset your password";

    const response = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: {
        accept: "application/json",
        "content-type": "application/json",
        "api-key": process.env.BREVO_API_KEY,
      },
      body: JSON.stringify({
        sender: { name: "taskOra", email: process.env.SENDER_EMAIL },
        to: [{ email }],
        subject: subject,
        htmlContent: `
        <div style="font-family:'Segoe UI',Tahoma,Geneva,Verdana,sans-serif;background-color:#f4f7fa;padding:40px 20px;margin:0"><div style="max-width:500px;margin:0 auto;background-color:#fff;border-radius:12px;overflow:hidden;box-shadow:0 4px 12px rgba(0,0,0,.08);border:1px solid #e1e8ed"><div style="background:linear-gradient(135deg,#4f46e5,#3b82f6);padding:28px 20px;text-align:center"><h1 style="color:#fff;margin:0;font-size:26px;letter-spacing:1px">taskOra</h1><p style="color:#e0e7ff;margin:6px 0 0;font-size:13px">Smart Task & Productivity Manager</p></div><div style="padding:32px 28px;text-align:center;color:#334155"><h2 style="margin-top:0;color:#1e293b;font-size:20px">Verification Code</h2><p style="font-size:15px;line-height:1.6;color:#475569;margin-bottom:24px">${message}</p><div style="background-color:#f8fafc;border:2px dashed #cbd5e1;border-radius:10px;padding:18px;margin:24px 0"><span style="font-size:32px;font-weight:700;letter-spacing:10px;color:#4f46e5;display:inline-block;padding-left:10px">${otp}</span></div><p style="font-size:13px;color:#64748b;margin-top:20px">⏳ This code will expire in<strong style="color:#ef4444"> 5 minutes</strong>.</p></div><div style="background-color:#f8fafc;padding:18px 24px;text-align:center;border-top:1px solid #e2e8f0"><p style="font-size:12px;color:#94a3b8;margin:0 0 6px">If you did not request this email, please ignore it safely.</p><p style="font-size:12px;color:#94a3b8;margin:0">&copy; ${new Date().getFullYear()} taskOra. All rights reserved.</p></div></div></div>
        `,
      }),
      signal: AbortSignal.timeout(10000),
    });

    if (!response.ok) {
      const errText = await response.text();
      throw new Error(`Brevo error ${response.status}: ${errText}`);
    }

    return await response.json();
  } catch (error) {
    console.error("Failed to send OTP email:", error);
    throw new Error("Could not send OTP email. Please try again.");
  }
};

module.exports = sendOtpEmail;
