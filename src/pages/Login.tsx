import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { trpc } from "@/providers/trpc";
import { useNavigate } from "react-router";
import { useState } from "react";
import { Loader2, Compass, Mail, Lock, LogIn, AlertCircle } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { toast } from "sonner";

export default function Login() {
  const navigate = useNavigate();
  const [loggingIn, setLoggingIn] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authLoading, setAuthLoading] = useState(false);

  const loginMock = trpc.auth.loginMock.useMutation({
    onSuccess: (data) => {
      // Store the mock admin token
      if (data?.token) {
        localStorage.setItem("mock_admin_token", data.token);
      }
      toast.success("Successfully logged in as Mock Admin");
      navigate("/admin");
    },
    onError: (err: any) => {
      toast.error(`Mock login failed: ${err.message}`);
      setLoggingIn(false);
    },
  });

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password) {
      toast.error("Please fill in all fields");
      return;
    }

    setAuthLoading(true);
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });
      if (error) throw error;
      toast.success("Logged in successfully!");
      navigate("/admin");
    } catch (err: any) {
      toast.error(err.message || "Authentication error occurred");
    } finally {
      setAuthLoading(false);
    }
  };

  const handleGoogleAuth = async () => {
    setAuthLoading(true);
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: `${window.location.origin}/admin`,
        },
      });
      if (error) throw error;
    } catch (err: any) {
      toast.error(err.message || "OAuth redirection error occurred");
      setAuthLoading(false);
    }
  };

  const handleMockBypass = () => {
    setLoggingIn(true);
    loginMock.mutate();
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4" style={{ backgroundColor: '#001233' }}>
      <Card className="w-full max-w-md bg-[#2B2D42]/30 border-[#F7FFF7]/10 text-[#F7FFF7] backdrop-blur-md shadow-2xl">
        <CardHeader className="text-center pb-2">
          <div className="flex justify-center mb-2">
            <Compass className="w-10 h-10 text-[#FFD60A] animate-pulse" />
          </div>
          <CardTitle className="font-display font-bold text-3xl text-[#F7FFF7]">Royal Tours Portal</CardTitle>
          <CardDescription className="text-[#CED0CE]/75 font-body">
            Sign in to access admin tools
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          {/* Supabase credentials warning banner */}
          <div className="bg-[#FFD60A]/10 border border-[#FFD60A]/30 rounded-lg p-3 flex gap-2 text-xs text-[#FFD60A]">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold mb-0.5">Access Control Notice</p>
              <p className="opacity-80">This portal only allows verified administrators. Registration is disabled. Use the developer sandbox below if keys are not configured.</p>
            </div>
          </div>

          <form onSubmit={handleEmailAuth} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="email" className="text-sm font-semibold text-[#F7FFF7]/90">Email Address</Label>
              <div className="relative">
                <Mail className="absolute left-3 top-2.5 h-4.5 w-4.5 text-[#CED0CE]/40" />
                <Input
                  id="email"
                  type="email"
                  placeholder="singhahasas94@gmail.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="pl-10 bg-[#001233]/50 border-[#F7FFF7]/10 text-[#F7FFF7] focus-visible:border-[#FFD60A] focus-visible:ring-[#FFD60A]/20"
                  disabled={authLoading || loggingIn}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="password" className="text-sm font-semibold text-[#F7FFF7]/90">Password</Label>
              <div className="relative">
                <Lock className="absolute left-3 top-2.5 h-4.5 w-4.5 text-[#CED0CE]/40" />
                <Input
                  id="password"
                  type="password"
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="pl-10 bg-[#001233]/50 border-[#F7FFF7]/10 text-[#F7FFF7] focus-visible:border-[#FFD60A] focus-visible:ring-[#FFD60A]/20"
                  disabled={authLoading || loggingIn}
                />
              </div>
            </div>

            <Button
              type="submit"
              className="w-full bg-[#FFD60A] text-[#001233] hover:bg-[#e6c109] font-body font-semibold transition-all duration-200"
              size="lg"
              disabled={authLoading || loggingIn}
            >
              {authLoading ? (
                <Loader2 className="w-4 h-4 animate-spin mr-2" />
              ) : (
                <LogIn className="w-4 h-4 mr-2" />
              )}
              Sign In
            </Button>
          </form>

          <div className="relative flex py-2 items-center">
            <div className="flex-grow border-t border-[#F7FFF7]/10"></div>
            <span className="flex-shrink mx-4 text-xs uppercase tracking-wider text-[#CED0CE]/40 font-mono-display">Or Continue With</span>
            <div className="flex-grow border-t border-[#F7FFF7]/10"></div>
          </div>

          {/* Google OAuth Provider */}
          <Button
            type="button"
            variant="outline"
            className="w-full border-[#F7FFF7]/10 text-[#F7FFF7] hover:bg-[#F7FFF7]/5 font-body bg-[#001233]/30"
            size="lg"
            onClick={handleGoogleAuth}
            disabled={authLoading || loggingIn}
          >
            <svg className="w-5 h-5 mr-2" viewBox="0 0 24 24" fill="currentColor">
              <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4" />
              <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
              <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" fill="#FBBC05" />
              <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" fill="#EA4335" />
            </svg>
            Google
          </Button>

          <div className="relative flex py-2 items-center">
            <div className="flex-grow border-t border-[#F7FFF7]/10"></div>
            <span className="flex-shrink mx-4 text-xs uppercase tracking-wider text-[#CED0CE]/40 font-mono-display">Or Developer Sandbox</span>
            <div className="flex-grow border-t border-[#F7FFF7]/10"></div>
          </div>

          <Button
            type="button"
            variant="outline"
            className="w-full border-[#FFD60A]/30 text-[#FFD60A] hover:bg-[#FFD60A]/10 font-body bg-transparent"
            size="lg"
            disabled={loggingIn || authLoading}
            onClick={handleMockBypass}
          >
            {loggingIn ? (
              <Loader2 className="w-4 h-4 animate-spin mr-2 text-[#FFD60A]" />
            ) : null}
            Bypass to Mock Admin
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
