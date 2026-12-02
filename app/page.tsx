import { SBRAApp } from "@/components/sbra-app";
import { NetworkWorkspace } from "@/components/network-workspace";
import { LaunchShell } from "@/components/launch/launch-shell";
import { isBackendEnabled } from "@/lib/backend";
import { localDemoEnabled } from "@/lib/local-demo";

export default function Home() {
  return (
    <LaunchShell>
      {isBackendEnabled() ? <NetworkWorkspace localDemo={localDemoEnabled()} /> : <SBRAApp />}
    </LaunchShell>
  );
}
