import { createFileRoute, Navigate } from "@tanstack/react-router";
import { ChatApp } from "@/components/chat/ChatApp";
import { useAuth } from "@/context/AuthContext";

export const Route = createFileRoute("/chat")({
  component: ChatRoute,
});

function ChatRoute() {
  const { isAuthenticated } = useAuth();
  if (!isAuthenticated) return <Navigate to="/login" />;
  return <ChatApp />;
}
