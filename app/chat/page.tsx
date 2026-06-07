import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { ChatWorkspace } from "@/components/ChatWorkspace";

export default async function ChatPage() {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  // Middleware already gates this, but guard again for safety.
  if (!user) {
    redirect("/login");
  }

  return <ChatWorkspace userEmail={user.email ?? "Signed in"} />;
}
