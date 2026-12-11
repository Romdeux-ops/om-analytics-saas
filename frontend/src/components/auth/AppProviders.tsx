import { AuthProvider } from "@/src/components/auth/AuthProvider";
import { StadiumEntranceProvider } from "@/src/components/entrance/StadiumEntrance";
import { NavPrefetch } from "@/src/components/ui/NavPrefetch";

export function AppProviders({ children }: { children: React.ReactNode }) {
  return (
    <StadiumEntranceProvider>
      <AuthProvider>
        <NavPrefetch />
        {children}
      </AuthProvider>
    </StadiumEntranceProvider>
  );
}
