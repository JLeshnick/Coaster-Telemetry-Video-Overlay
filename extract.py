import re

with open('src/hooks/useVideoExport.ts', 'r') as f:
    content = f.read()

# Lines 16 to 776 are approximately what we want, but let's extract by regex or just exact lines.
lines = content.split('\n')
# useVideoExport starts at: export function useVideoExport
start_idx = 0
for i, line in enumerate(lines):
    if line.startswith('export function useVideoExport'):
        start_idx = i
        break

extracted_code = '\n'.join(lines[15:start_idx])
imports = """import { METRICS, TIMELINE_HZ, SPARKLINE_WINDOW_S } from '@/lib/constants';
import { getAutoMax } from '@/lib/utils';
import type { TelemetryFrame, MetricKey, ChartPoint, TrackPoint, Widget } from '@/lib/types';
import { useHUDStore } from '@/stores/useHUDStore';
"""

with open('src/lib/hud-render.ts', 'w') as f:
    f.write(imports + '\n' + extracted_code)

# Then we remove the extracted code from useVideoExport.ts
new_useVideoExport = '\n'.join(lines[:15]) + '\nimport { drawHUD } from "@/lib/hud-render";\n' + '\n'.join(lines[start_idx:])
with open('src/hooks/useVideoExport.ts', 'w') as f:
    f.write(new_useVideoExport)
