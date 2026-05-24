import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useAuth } from "@/context/AuthContext";
import type { User } from "@/context/AuthContext";

export const Route = createFileRoute("/auth/callback")({
  component: AuthCallback,
});

function AuthCallback() {
  const { loginWithGoogleCallback } = useAuth();
  const navigate = useNavigate();
  const [status, setStatus] = useState("Completing sign in...");

  useEffect(() => {
    const run = async () => {
      const params = new URLSearchParams(window.location.search);
      const accessToken = params.get("accessToken");
      const refreshToken = params.get("refreshToken");
      const needsKeySetup = params.get("needsKeySetup") === "true";
      const error = params.get("error");

      if (error || !accessToken || !refreshToken) {
        setStatus("Sign in failed. Redirecting...");
        setTimeout(() => navigate({ to: "/login" }), 2000);
        return;
      }

      try {
        setStatus("Setting up your secure keys...");

        const res = await fetch("https://localhost:5000/api/auth/me", {
          headers: { Authorization: `Bearer ${accessToken}` },
        });
        const data = await res.json();
        const userInfo: User = {
          id: data.data.id ?? data.data._id,
          username: data.data.username,
          email: data.data.email,
          displayName: data.data.displayName,
          avatar: data.data.avatar,
          provider: "google",
        };

        await loginWithGoogleCallback(accessToken, refreshToken, userInfo, needsKeySetup);

        setStatus("Done! Entering cipher...");
        setTimeout(() => navigate({ to: "/chat" }), 500);
      } catch (err) {
        console.error("Google callback error:", err);
        setStatus("Something went wrong. Redirecting...");
        setTimeout(() => navigate({ to: "/login" }), 2000);
      }
    };

    run();
  }, []);

  return (
    <div style={{
      display: "flex", flexDirection: "column",
      alignItems: "center", justifyContent: "center",
      height: "100vh", gap: "16px",
    }}>
      <div style={{
        width: "40px", height: "40px", borderRadius: "50%",
        border: "3px solid #639922",
        borderTopColor: "transparent",
        animation: "spin 0.8s linear infinite",
      }} />
      <p style={{ fontSize: "14px", color: "gray" }}>{status}</p>
      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}