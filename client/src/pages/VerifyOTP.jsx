import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import AuthCard from "../components/AuthCard.jsx";
import Notice from "../components/Notice.jsx";
import { useAuth } from "../context/AuthContext.jsx";
export default function VerifyOTP() {
  const { pending, verifyRegistration, resendRegistrationOtp } = useAuth();
  const navigate = useNavigate();
  const [code, setCode] = useState(""),
    [seconds, setSeconds] = useState(60),
    [error, setError] = useState(""),
    [success, setSuccess] = useState("");
  useEffect(() => {
    if (seconds <= 0) return;
    const timer = setTimeout(() => setSeconds((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [seconds]);

  // otp verify
  const verify = async (e) => {
    e.preventDefault();

    setError("");
    setSuccess("");

    try {
      await verifyRegistration(code);

      setSuccess("Email verified successfully!");

      navigate("/login", {
        state: {
          message: "Email verified successfully. Please login."
        }
      });
    } catch (err) {
      setError(err.message);
    }
  };

  //resend otp function
  const handleResendOtp = async () => {
    setError("");
    setSuccess("");

    try {
      const response = await resendRegistrationOtp();

      setSuccess(response.message || "A new OTP has been sent to your email.");

      // Start 60-second countdown
      setSeconds(60);

      // Clear previous OTP
      setCode("");
    } catch (err) {
      setError(err.message);
    }
  };

  if (!pending)
    return (
      <AuthCard
        title="No pending verification"
        subtitle="Register first to receive a demo verification step."
        footer={<Link to="/register">Go to registration</Link>}
      />
    );
  return (
    <AuthCard
      title="Verify your email"
      subtitle={`Enter the 6-digit code for ${pending.email}.`}
      footer={
        <>
          Wrong email? <Link to="/register">Register again</Link>
        </>
      }
    >
      <form onSubmit={verify} className="form-stack">
        <Notice>{error}</Notice>
        <Notice type="success">{success}</Notice>
        <label className="field">
          <span>6-digit verification code</span>
          <input
            className="input otp-input"
            inputMode="numeric"
            maxLength="6"
            placeholder="000000"
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
          />
        </label>
        <p className="demo-hint">Please check your email for the 6-digit verification code.</p>
        <button className="btn btn-primary full" disabled={code.length !== 6}>
          Verify and continue
        </button>
        // resend otp button
        <button type="button" className="text-button" disabled={seconds > 0} onClick={handleResendOtp}>
          {seconds > 0 ? `Resend code in 00:${String(seconds).padStart(2, "0")}` : "Resend OTP"}
        </button>
      </form>
    </AuthCard>
  );
}
