import { Link, Route, Routes } from "react-router-dom";
import { EmptyState } from "@/components/States";
import { AppLayout } from "@/layouts/AppLayout";
import { ChaosControlsPage } from "@/pages/chaos/ChaosControlsPage";
import { ChaosDashboardPage } from "@/pages/chaos/ChaosDashboardPage";
import { ChaosEndpointsPage } from "@/pages/chaos/ChaosEndpointsPage";
import { ChaosLogsPage } from "@/pages/chaos/ChaosLogsPage";
import { ChaosRuleFormPage } from "@/pages/chaos/ChaosRuleFormPage";
import { ChaosRulesPage } from "@/pages/chaos/ChaosRulesPage";
import { DataSettingsPage } from "@/pages/DataSettingsPage";
import { DeveloperPage } from "@/pages/DeveloperPage";
import { EnvironmentFormPage } from "@/pages/environments/EnvironmentFormPage";
import { EnvironmentsPage } from "@/pages/environments/EnvironmentsPage";
import { OpenApiDocumentPage } from "@/pages/openapi/OpenApiDocumentPage";
import { OpenApiListPage } from "@/pages/openapi/OpenApiListPage";
import { SecuritySettingsPage } from "@/pages/SecuritySettingsPage";
import { RecorderPage } from "@/pages/traffic/RecorderPage";
import { SessionPage } from "@/pages/traffic/SessionPage";
import { TrafficReplaysPage } from "@/pages/traffic/TrafficReplaysPage";
import { EndpointEditorPage } from "@/pages/EndpointEditorPage";
import { EndpointsPage } from "@/pages/EndpointsPage";
import { InspectorPage } from "@/pages/InspectorPage";
import { OverviewPage } from "@/pages/OverviewPage";
import { SettingsPage } from "@/pages/SettingsPage";
import { ReplayHistoryPage } from "@/pages/webhooks/ReplayHistoryPage";
import { WebhookDashboardPage } from "@/pages/webhooks/WebhookDashboardPage";
import { WebhookEndpointPage } from "@/pages/webhooks/WebhookEndpointPage";
import { WebhookEndpointsPage } from "@/pages/webhooks/WebhookEndpointsPage";
import { WebhookEventsPage } from "@/pages/webhooks/WebhookEventsPage";
import { WebhookFormPage } from "@/pages/webhooks/WebhookFormPage";

export function App() {
  return (
    <Routes>
      <Route element={<AppLayout />}>
        <Route index element={<OverviewPage />} />
        <Route path="endpoints" element={<EndpointsPage />} />
        <Route path="endpoints/new" element={<EndpointEditorPage />} />
        <Route path="endpoints/:id/edit" element={<EndpointEditorPage />} />
        <Route path="requests" element={<InspectorPage />} />
        <Route path="webhooks" element={<WebhookDashboardPage />} />
        <Route path="webhooks/endpoints" element={<WebhookEndpointsPage />} />
        <Route path="webhooks/endpoints/new" element={<WebhookFormPage />} />
        <Route path="webhooks/endpoints/:id" element={<WebhookEndpointPage />} />
        <Route path="webhooks/endpoints/:id/edit" element={<WebhookFormPage />} />
        <Route path="webhooks/events" element={<WebhookEventsPage />} />
        <Route path="webhooks/replays" element={<ReplayHistoryPage />} />
        <Route path="chaos" element={<ChaosDashboardPage />} />
        <Route path="chaos/rules" element={<ChaosRulesPage />} />
        <Route path="chaos/rules/new" element={<ChaosRuleFormPage />} />
        <Route path="chaos/rules/:id/edit" element={<ChaosRuleFormPage />} />
        <Route path="chaos/endpoints" element={<ChaosEndpointsPage />} />
        <Route path="chaos/logs" element={<ChaosLogsPage />} />
        <Route path="chaos/controls" element={<ChaosControlsPage />} />
        <Route path="traffic" element={<RecorderPage />} />
        <Route path="traffic/sessions/:id" element={<SessionPage />} />
        <Route path="traffic/replays" element={<TrafficReplaysPage />} />
        <Route path="openapi" element={<OpenApiListPage />} />
        <Route path="openapi/:id" element={<OpenApiDocumentPage />} />
        <Route path="environments" element={<EnvironmentsPage />} />
        <Route path="environments/new" element={<EnvironmentFormPage />} />
        <Route path="environments/:id" element={<EnvironmentFormPage />} />
        <Route path="developer" element={<DeveloperPage />} />
        <Route path="settings/security" element={<SecuritySettingsPage />} />
        <Route path="settings/data" element={<DataSettingsPage />} />
        <Route path="settings" element={<SettingsPage />} />
        <Route path="*" element={<EmptyState title="Page not found" action={<Link className="underline" to="/">Go to Overview</Link>} />} />
      </Route>
    </Routes>
  );
}
