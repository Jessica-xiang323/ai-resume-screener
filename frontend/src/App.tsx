import { Navigate, Route, Routes } from "react-router-dom";
import { AppShell } from "./components/AppShell";
import { CommandPalette } from "./components/CommandPalette";
import { CommandPaletteProvider } from "./context/CommandPaletteContext";
import { DirtyProvider } from "./context/DirtyContext";
import { CandidatesPage } from "./pages/CandidatesPage";
import { ComponentsPage } from "./pages/ComponentsPage";
import { DashboardPage } from "./pages/DashboardPage";
import { ImportPage } from "./pages/ImportPage";
import { JobsPage } from "./pages/JobsPage";
import { ReviewPage } from "./pages/ReviewPage";
import { RunsPage } from "./pages/RunsPage";
import { SettingsPage } from "./pages/SettingsPage";
import { ToastViewport } from "./ui";

export default function App() {
  return (
    <DirtyProvider>
      <CommandPaletteProvider>
        <Routes>
          <Route element={<AppShell />}>
            <Route index element={<DashboardPage />} />
            <Route path="import" element={<ImportPage />} />
            <Route path="jobs" element={<JobsPage />} />
            <Route path="runs" element={<RunsPage />} />
            <Route path="candidates" element={<CandidatesPage />} />
            <Route path="review" element={<ReviewPage />} />
            <Route path="settings" element={<SettingsPage />} />
            <Route path="components" element={<ComponentsPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
        <CommandPalette />
        <ToastViewport />
      </CommandPaletteProvider>
    </DirtyProvider>
  );
}
