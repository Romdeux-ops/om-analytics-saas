import { AuthProvider } from "@/src/components/auth/AuthProvider";
import { StadiumEntranceProvider } from "@/src/components/entrance/StadiumEntrance";
import { MotionProvider } from "@/src/components/ui/MotionProvider";
import { NavPrefetch } from "@/src/components/ui/NavPrefetch";

export function AppProviders({ children }: { children: React.ReactNode }) {
  return (
    <MotionProvider>
      <StadiumEntranceProvider>
        <AuthProvider>
          <NavPrefetch />
          {children}
        </AuthProvider>
      </StadiumEntranceProvider>
    </MotionProvider>
  );
}
