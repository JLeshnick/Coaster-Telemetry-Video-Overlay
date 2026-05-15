import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { OffsetSlider } from './OffsetSlider';
import { PointSyncTool } from './PointSyncTool';
import { AutoSyncTool } from './AutoSyncTool';
import { AccelerationPreview } from './AccelerationPreview';
import { useUIStore } from '@/stores/useUIStore';
import type React from 'react';

interface Props {
  videoRef: React.RefObject<HTMLVideoElement | null>;
}

export function SyncPanel({ videoRef }: Props) {
  const { syncPanelTab, setSyncPanelTab } = useUIStore();

  return (
    <div className="space-y-4">
      <AccelerationPreview />

      <Tabs value={syncPanelTab} onValueChange={(v) => setSyncPanelTab(v as typeof syncPanelTab)}>
        <TabsList className="w-full bg-white/5">
          <TabsTrigger value="offset" className="flex-1 text-xs">Offset Slider</TabsTrigger>
          <TabsTrigger value="point" className="flex-1 text-xs">Point Sync</TabsTrigger>
          <TabsTrigger value="auto" className="flex-1 text-xs">Auto-Detect</TabsTrigger>
        </TabsList>

        <TabsContent value="offset" className="mt-4">
          <OffsetSlider />
        </TabsContent>

        <TabsContent value="point" className="mt-4">
          <PointSyncTool videoRef={videoRef} />
        </TabsContent>

        <TabsContent value="auto" className="mt-4">
          <AutoSyncTool videoRef={videoRef} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
