import { Navigate, Route, Routes } from "react-router-dom";
import { AppShell } from "./components/AppShell";
import { AuthGate } from "./components/AuthGate";
import { CommandPalette } from "./components/CommandPalette";
import { CommandPaletteProvider } from "./context/CommandPaletteContext";
import { DirtyProvider } from "./context/DirtyContext";
import { CandidatesPage } from "./pages/CandidatesPage";
import { ChatPage } from "./pages/ChatPage";
import { DashboardPage } from "./pages/DashboardPage";
import { ImportPage } from "./pages/ImportPage";
import { ProfilePage } from "./pages/ProfilePage";
import { RunsPage } from "./pages/RunsPage";
import { SettingsPage } from "./pages/SettingsPage";
import { ToastViewport } from "./ui";

export default function App() {
  return (
    <DirtyProvider>
      <CommandPaletteProvider>
        <AuthGate>
          <Routes>
          <Route element={<AppShell />}>
            <Route index element={<DashboardPage />} />
            <Route path="candidates" element={<CandidatesPage />} />
            <Route path="assistant" element={<ChatPage />} />
            <Route path="settings" element={<SettingsPage />} />
            <Route path="import" element={<ImportPage />} />
            <Route path="runs" element={<RunsPage />} />
            <Route path="profile" element={<ProfilePage />} />
            <Route path="jobs" element={<Navigate to="/" replace />} />
            <Route path="review" element={<Navigate to="/candidates?view=review" replace />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
          </Routes>
          <CommandPalette />
        </AuthGate>
        <ToastViewport />
      </CommandPaletteProvider>
    </DirtyProvider>
  );
}
