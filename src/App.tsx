import React, { useState, useRef, useEffect, useCallback } from "react";
import {
  UploadCloud,
  Play,
  Pause,
  AlignVerticalSpaceAround,
  Crosshair,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "./components/ui/card";
import { Button } from "./components/ui/button";
import { Slider } from "./components/ui/slider";
import { Badge } from "./components/ui/badge";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "./components/ui/tabs";
import { parseCSVData, TelemetryData } from "./lib/data-processing";
import { HUDOverlay } from "./components/HUDOverlay";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip as RechartsTooltip,
  ResponsiveContainer,
  ReferenceLine,
} from "recharts";
import Plot from "react-plotly.js";

// --- Sub-components for better performance and to avoid hook order issues ---

interface ChartProps {
  telemetry: TelemetryData | null;
  chartTime: number;
  syncOffset: number;
  hrFile: File | null;
  onSync: (point: any) => void;
}

const TelemetryChart = React.memo(
  ({ telemetry, chartTime, syncOffset, hrFile, onSync }: ChartProps) => {
    if (!telemetry)
      return (
        <div className="h-full flex items-center justify-center text-white/20">
          No data loaded
        </div>
      );

    return (
      <div style={{ width: "100%", height: "256px", position: "relative" }}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart
            data={telemetry.chartData}
            onClick={onSync}
            margin={{ right: 40, top: 10, bottom: 0, left: 0 }}
          >
            <XAxis
              dataKey="t"
              type="number"
              domain={["dataMin", "dataMax"]}
              tick={{ fill: "rgba(255,255,255,0.4)", fontSize: 10 }}
              tickFormatter={(val) => Number(val).toFixed(0) + "s"}
            />
            <YAxis
              yAxisId="left"
              tick={{ fill: "#4ade80", fontSize: 10 }}
              orientation="left"
              dataKey="spd"
              domain={["auto", "auto"]}
              width={30}
            />
            <YAxis
              yAxisId="right"
              tick={{ fill: "#60a5fa", fontSize: 10 }}
              orientation="right"
              dataKey="val"
              domain={[0, 6]}
              width={30}
            />
            <YAxis
              yAxisId="alt"
              tick={{ fill: "#c084fc", fontSize: 10 }}
              orientation="right"
              dataKey="alt"
              domain={["auto", "auto"]}
              width={40}
              dx={30}
            />
            {hrFile && <YAxis yAxisId="hr" hide domain={["auto", "auto"]} />}
            <RechartsTooltip
              contentStyle={{
                backgroundColor: "rgba(15, 23, 42, 0.8)",
                backdropFilter: "blur(12px)",
                border: "1px solid rgba(255,255,255,0.1)",
                borderRadius: "8px",
              }}
              labelStyle={{ color: "rgba(255,255,255,0.6)" }}
              formatter={(value: any, name: string) => {
                if (name === "spd")
                  return [Number(value).toFixed(1) + " MPH", "Speed"];
                if (name === "val")
                  return [Number(value).toFixed(2) + " G", "G-Force"];
                if (name === "alt")
                  return [Number(value).toFixed(0) + " FT", "Altitude"];
                if (name === "hr")
                  return [Number(value).toFixed(0) + " BPM", "Heart Rate"];
                return [value, name];
              }}
            />
            <Line
              yAxisId="left"
              type="monotone"
              dataKey="spd"
              stroke="#4ade80"
              strokeWidth={1.5}
              dot={false}
              isAnimationActive={false}
            />
            <Line
              yAxisId="right"
              type="monotone"
              dataKey="val"
              stroke="#60a5fa"
              strokeWidth={1.5}
              dot={false}
              isAnimationActive={false}
            />
            <Line
              yAxisId="alt"
              type="monotone"
              dataKey="alt"
              stroke="#c084fc"
              strokeWidth={1.5}
              dot={false}
              isAnimationActive={false}
            />
            {hrFile && (
              <Line
                yAxisId="hr"
                type="monotone"
                dataKey="hr"
                stroke="#f87171"
                strokeWidth={1.5}
                dot={false}
                isAnimationActive={false}
              />
            )}
            <ReferenceLine
              x={Math.max(0, chartTime - syncOffset)}
              stroke="#3b82f6"
              strokeWidth={2}
              yAxisId="left"
              strokeDasharray="3 3"
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    );
  },
);

interface PlotProps {
  telemetry: TelemetryData | null;
  chartTime: number;
  syncOffset: number;
}

const TrackPlot3D = React.memo(
  ({ telemetry, chartTime, syncOffset }: PlotProps) => {
    if (!telemetry) return null;

    const trackData = React.useMemo(() => {
        return {
            x: telemetry.chartData.map((d) => d.track_x),
            y: telemetry.chartData.map((d) => d.track_y),
            z: telemetry.chartData.map((d) => d.alt)
        };
    }, [telemetry]);

    const currentPointIndex = Math.floor(
      Math.max(0, chartTime - syncOffset) * 10,
    );
    const currentPoint =
      telemetry.merged[currentPointIndex] || telemetry.merged[0];

    return (
      <Plot
        data={[
          {
            x: trackData.x,
            y: trackData.y,
            z: trackData.z,
            type: "scatter3d",
            mode: "lines",
            line: { color: "rgba(59, 130, 246, 0.5)", width: 3 },
            hoverinfo: "none",
          },
          {
            x: [currentPoint.track_x || 0],
            y: [currentPoint.track_y || 0],
            z: [currentPoint.alt || 0],
            type: "scatter3d",
            mode: "markers",
            marker: { color: "#ef4444", size: 6, opacity: 1 },
          },
        ]}
        layout={{
          paper_bgcolor: "transparent",
          plot_bgcolor: "transparent",
          margin: { l: 0, r: 0, b: 0, t: 0 },
          autosize: true,
          scene: {
            xaxis: {
              showgrid: false,
              zeroline: false,
              showline: false,
              ticks: "",
              showticklabels: false,
              visible: false,
            },
            yaxis: {
              showgrid: false,
              zeroline: false,
              showline: false,
              ticks: "",
              showticklabels: false,
              visible: false,
            },
            zaxis: {
              showgrid: false,
              zeroline: false,
              showline: false,
              ticks: "",
              showticklabels: false,
              visible: false,
            },
            camera: { projection: { type: "orthographic" } },
          },
        }}
        config={{ displayModeBar: false }}
        style={{ width: "100%", height: "100%" }}
      />
    );
  },
);

export default function App() {
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [videoUrl, setVideoUrl] = useState<string>("");
  const [accFile, setAccFile] = useState<File | null>(null);
  const [locFile, setLocFile] = useState<File | null>(null);
  const [barFile, setBarFile] = useState<File | null>(null);
  const [hrFile, setHrFile] = useState<File | null>(null);
  const [telemetry, setTelemetry] = useState<TelemetryData | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  // Sync state
  const [syncOffset, setSyncOffset] = useState<number>(0);
  const [videoTime, setVideoTime] = useState<number>(0);
  const [chartTime, setChartTime] = useState<number>(0); // Throttled time for chart
  const [duration, setDuration] = useState<number>(0);
  const [isScrubbing, setIsScrubbing] = useState(false);
  const wasPlayingRef = useRef(false);

  const [isPlaying, setIsPlaying] = useState(false);

  // HUD layout logic
  const [positions, setPositions] = useState({
    speed: "Bottom Left",
    gforce: "Bottom Center",
    altitude: "Bottom Right",
    heartRate: "Top Left",
  });
  const [showTrackOverlay, setShowTrackOverlay] = useState(false);

  const videoRef = useRef<HTMLVideoElement>(null);

  // Handle local file selections
  const handleVideoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      setVideoFile(file);
      setVideoUrl(URL.createObjectURL(file));
      // Reset state
      setVideoTime(0);
      setSyncOffset(0);
      setDuration(0);
    }
  };

  const onLoadedMetadata = () => {
    if (videoRef.current) {
      setDuration(videoRef.current.duration);
    }
  };

  const processDataFiles = async () => {
    if (!accFile || !locFile) return;
    setIsLoading(true);
    try {
      const accText = await accFile.text();
      const locText = await locFile.text();
      const barText = barFile ? await barFile.text() : undefined;
      const hrText = hrFile ? await hrFile.text() : undefined;
      const data = await parseCSVData(accText, locText, barText, hrText);
      setTelemetry(data);
    } catch (err) {
      console.error(err);
      alert("Error parsing CSV data.");
    } finally {
      setIsLoading(false);
    }
  };

  // Auto trigger removed
  // useEffect(() => {
  //   if (accFile && locFile) {
  //     processDataFiles();
  //   }
  // }, [accFile, locFile, barFile, hrFile]);

  // Sync loop for Chart and UI only (Throttled)
  useEffect(() => {
    let animationFrameId: number;
    let lastChartUpdate = 0;

    const updateMetrics = (time: number) => {
      if (videoRef.current && !isScrubbingRef.current) {
        const vt = videoRef.current.currentTime;
        
        // Only update App state for videoTime and chartTime at a lower frequency
        // to prevent full app reconciliation loops every 16ms
        if (time - lastChartUpdate > 200) {
          setVideoTime(vt);
          setChartTime(vt);
          if (videoRef.current.duration && duration !== videoRef.current.duration) {
              setDuration(videoRef.current.duration);
          }
          lastChartUpdate = time;
        }
      }
      animationFrameId = requestAnimationFrame(updateMetrics);
    };

    animationFrameId = requestAnimationFrame(updateMetrics);
    return () => cancelAnimationFrame(animationFrameId);
  }, [telemetry, syncOffset, isScrubbing]);

  const isScrubbingRef = useRef(false);

  const handleScrubChange = (val: number[]) => {
    let newTime = val?.[0];
    if (newTime === undefined || !isFinite(newTime) || isNaN(newTime)) {
      newTime = 0;
    }

    if (!isScrubbingRef.current) {
      isScrubbingRef.current = true;
      setIsScrubbing(true);
      if (videoRef.current && !videoRef.current.paused) {
        wasPlayingRef.current = true;
        videoRef.current.pause();
        setIsPlaying(false);
      } else {
        wasPlayingRef.current = false;
      }
    }

    setVideoTime(newTime);
    setChartTime(newTime);
    if (videoRef.current) {
      videoRef.current.currentTime = newTime;
    }
  };

  const handleScrubCommit = (val: number[]) => {
    isScrubbingRef.current = false;
    setIsScrubbing(false);
    let newTime = val?.[0];
    if (newTime !== undefined && isFinite(newTime) && !isNaN(newTime)) {
      if (videoRef.current) {
        videoRef.current.currentTime = newTime;
      }
    }
    if (videoRef.current && wasPlayingRef.current) {
      videoRef.current.play();
      setIsPlaying(true);
    }
  };

  const togglePlay = () => {
    if (videoRef.current) {
      if (videoRef.current.paused) {
        videoRef.current.play();
        setIsPlaying(true);
      } else {
        videoRef.current.pause();
        setIsPlaying(false);
      }
    }
  };

  const syncToChart = useCallback(
    (chartPoint: any) => {
      // Recharts onClick can pass activeLabel (the X value) or activePayload
      if (chartPoint && videoRef.current) {
        const selectedDataTime =
          chartPoint.activeLabel !== undefined
            ? Number(chartPoint.activeLabel)
            : chartPoint.activePayload?.[0]?.payload?.t;

        if (selectedDataTime !== undefined) {
          const currentVideoTime = videoRef.current.currentTime;
          setSyncOffset(currentVideoTime - selectedDataTime);
        }
      }
    },
    [syncOffset],
  ); // syncOffset used in setter

  return (
    <div className="min-h-screen font-sans p-6 text-slate-50">
      <div className="max-w-7xl mx-auto space-y-6">
        <header className="flex items-center justify-between glass px-6 py-4">
          <div>
            <h1 className="text-3xl font-bold tracking-tight text-white mb-1">
              Coaster HUD Master Studio
            </h1>
            <p className="text-blue-400/80 text-sm font-mono uppercase tracking-wider">
              Pro Sync & Layout Engine
            </p>
          </div>
        </header>

        {!videoFile && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <Card className="glass">
              <CardHeader>
                <CardTitle className="text-white">1. Media Source</CardTitle>
              </CardHeader>
              <CardContent>
                <label className="border-2 border-dashed border-white/20 hover:border-blue-500/50 rounded-xl p-12 flex flex-col items-center justify-center cursor-pointer transition-all bg-white/5 hover:bg-white/10">
                  <UploadCloud className="w-10 h-10 mb-4 text-blue-400" />
                  <span className="text-sm font-medium text-slate-300">
                    Select POV Video (.mp4)
                  </span>
                  <input
                    type="file"
                    className="hidden"
                    accept="video/mp4,video/quicktime"
                    onChange={handleVideoSelect}
                  />
                </label>
              </CardContent>
            </Card>
          </div>
        )}

        {videoFile && !telemetry && (
          <Card className="glass">
            <CardHeader>
              <CardTitle className="text-white">2. Telemetry Sources</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-6">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
                <div className="glass-panel p-4">
                  <p className="mb-2 text-xs font-bold text-white/40 uppercase tracking-widest">
                    Accelerometer.csv
                  </p>
                  <input
                    type="file"
                    className="block w-full text-xs text-slate-300 file:mr-2 file:py-1.5 file:px-3 file:rounded-full file:border-0 file:bg-blue-600 file:text-white hover:file:bg-blue-500 transition-colors file:cursor-pointer"
                    onChange={(e) => setAccFile(e.target.files?.[0] || null)}
                  />
                </div>
                <div className="glass-panel p-4">
                  <p className="mb-2 text-xs font-bold text-white/40 uppercase tracking-widest">
                    Location.csv
                  </p>
                  <input
                    type="file"
                    className="block w-full text-xs text-slate-300 file:mr-2 file:py-1.5 file:px-3 file:rounded-full file:border-0 file:bg-blue-600 file:text-white hover:file:bg-blue-500 transition-colors file:cursor-pointer"
                    onChange={(e) => setLocFile(e.target.files?.[0] || null)}
                  />
                </div>
                <div className="glass-panel p-4">
                  <p className="mb-2 text-xs font-bold text-white/40 uppercase tracking-widest">
                    Barometer.csv{" "}
                    <span className="text-[9px] opacity-60">(Optional)</span>
                  </p>
                  <input
                    type="file"
                    className="block w-full text-xs text-slate-300 file:mr-2 file:py-1.5 file:px-3 file:rounded-full file:border-0 file:bg-purple-600 file:text-white hover:file:bg-purple-500 transition-colors file:cursor-pointer"
                    onChange={(e) => setBarFile(e.target.files?.[0] || null)}
                  />
                </div>
                <div className="glass-panel p-4">
                  <p className="mb-2 text-xs font-bold text-white/40 uppercase tracking-widest">
                    HeartRate.csv{" "}
                    <span className="text-[9px] opacity-60">(Optional)</span>
                  </p>
                  <input
                    type="file"
                    className="block w-full text-xs text-slate-300 file:mr-2 file:py-1.5 file:px-3 file:rounded-full file:border-0 file:bg-red-600 file:text-white hover:file:bg-red-500 transition-colors file:cursor-pointer"
                    onChange={(e) => setHrFile(e.target.files?.[0] || null)}
                  />
                </div>
              </div>
              <div className="flex justify-end gap-4 items-center">
                {isLoading && (
                  <p className="text-blue-400 font-mono text-sm">
                    Processing data matrices...
                  </p>
                )}
                <Button
                  onClick={processDataFiles}
                  disabled={!accFile || !locFile || isLoading}
                  className="bg-blue-600 hover:bg-blue-500 text-white rounded-full px-8 shadow-blue-900 shadow-lg"
                >
                  Load Telemetry
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

        {videoFile && telemetry && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            {/* Left Column: Video & Workspace */}
            <div className="lg:col-span-8 flex flex-col gap-6">
              {/* Video Container */}
              <div className="relative rounded-2xl overflow-hidden bg-black aspect-video border border-white/10 shadow-2xl glass">
                <video
                  ref={videoRef}
                  src={videoUrl}
                  className="w-full h-full object-contain"
                  onPlay={() => setIsPlaying(true)}
                  onPause={() => setIsPlaying(false)}
                  onLoadedMetadata={onLoadedMetadata}
                />
                <HUDOverlay
                  telemetry={telemetry}
                  syncOffset={syncOffset}
                  videoRef={videoRef}
                  positions={positions}
                  watermark="RAY-BAN META POV"
                />
                {showTrackOverlay && telemetry && (
                  <div className="absolute top-2 w-48 h-48 pointer-events-auto bg-black/40 backdrop-blur-md rounded-xl overflow-hidden border border-white/10 left-1/2 -translate-x-1/2 md:left-4 md:translate-x-0">
                    <TrackPlot3D
                      telemetry={telemetry}
                      chartTime={chartTime}
                      syncOffset={syncOffset}
                    />
                  </div>
                )}
              </div>

              {/* Playback Controls */}
              <div className="flex items-center gap-4 glass p-4">
                <Button
                  onClick={togglePlay}
                  variant="secondary"
                  size="icon"
                  className="w-12 h-12 rounded-full bg-white/10 hover:bg-white/20 text-white border border-white/10 transition-all"
                >
                  {isPlaying ? (
                    <Pause className="w-6 h-6" />
                  ) : (
                    <Play className="w-6 h-6" />
                  )}
                </Button>
                <div className="flex-1">
                  <Slider
                    value={[videoTime]}
                    min={0}
                    max={duration > 0 ? duration : 100}
                    step={0.01}
                    onValueChange={handleScrubChange}
                    onValueCommitted={handleScrubCommit}
                  />
                  <div className="flex justify-between text-xs font-mono text-white/50 mt-2">
                    <span>{(videoTime || 0).toFixed(2)}s</span>
                    <span>{(duration || 0).toFixed(2)}s</span>
                  </div>
                </div>
              </div>

              {/* Telemetry Sync Timeline */}
              <Card className="glass">
                <CardHeader className="pb-2">
                  <div className="flex items-center justify-between">
                    <CardTitle className="text-lg font-bold text-white flex items-center gap-2">
                      <AlignVerticalSpaceAround className="w-5 h-5 text-blue-500" />{" "}
                      Data Alignment Timeline
                    </CardTitle>
                    <Badge
                      variant="outline"
                      className="font-mono text-blue-400 bg-blue-500/10 border-blue-500/30"
                    >
                      Offset: {syncOffset.toFixed(2)}s | Pts: {telemetry.chartData.length} (MaxT: {telemetry.chartData[telemetry.chartData.length-1]?.t.toFixed(1)}s)
                    </Badge>
                  </div>
                  <p className="text-xs text-white/40 uppercase tracking-widest mt-2 flex flex-wrap gap-2">
                    <span>1. Pause video at landmark. 2. Click corresponding peak on chart to sync.</span>
                    <span className="text-orange-300 ml-auto">
                      Diag: Acc={telemetry.accel.length} Loc={telemetry.loc.length} Bar={telemetry.baro.length} Hr={telemetry.hr.length}
                    </span>
                  </p>
                </CardHeader>
                <CardContent className="h-64 min-h-[256px]">
                  <div className="w-full h-full min-w-0">
                    <TelemetryChart
                      telemetry={telemetry}
                      chartTime={chartTime}
                      syncOffset={syncOffset}
                      hrFile={hrFile}
                      onSync={syncToChart}
                    />
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Right Column: Settings & Grid Layout */}
            <div className="lg:col-span-4 flex flex-col gap-6">
              <Card className="glass flex-1">
                <CardHeader>
                  <CardTitle className="text-lg flex items-center gap-2 text-white">
                    <Crosshair className="w-5 h-5 text-blue-500" /> Layout &
                    Analysis
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-6">
                  <Tabs defaultValue="layout" className="w-full">
                    <TabsList className="w-full bg-white/5 border border-white/5 mb-4">
                      <TabsTrigger value="layout" className="flex-1">
                        HUD Layout
                      </TabsTrigger>
                      <TabsTrigger value="3d" className="flex-1">
                        3D Track Map
                      </TabsTrigger>
                    </TabsList>
                    <TabsContent value="layout" className="space-y-6">
                      {["speed", "gforce", "altitude", "heartRate"].map(
                        (metric) => (
                          <div key={metric} className="glass-panel p-4">
                            <label className="text-xs font-bold uppercase tracking-widest text-white/40 mb-4 block">
                              {metric} Position
                            </label>
                            <div className="grid grid-cols-3 gap-2">
                              {[
                                "Top Left",
                                "Top Center",
                                "Top Right",
                                "Mid Left",
                                "Mid Center",
                                "Mid Right",
                                "Bottom Left",
                                "Bottom Center",
                                "Bottom Right",
                              ].map((pos) => (
                                <button
                                  key={pos}
                                  onClick={() =>
                                    setPositions((p) => ({
                                      ...p,
                                      [metric]: pos,
                                    }))
                                  }
                                  className={`p-2 text-xs rounded-lg border transition-all ${positions[metric as keyof typeof positions] === pos ? "bg-blue-600 border-blue-500 text-white font-semibold accent-glow" : "bg-white/5 border-white/5 text-slate-400 hover:bg-white/10 hover:border-white/20"}`}
                                >
                                  {pos.split(" ")[0][0] + pos.split(" ")[1][0]}
                                </button>
                              ))}
                            </div>
                          </div>
                        ),
                      )}

                      <div className="pt-6 mt-6">
                        <div className="glass-panel p-4">
                          <h3 className="text-xs font-bold uppercase tracking-widest text-blue-400 mb-2">
                            Rendering Guide
                          </h3>
                          <p className="text-xs text-white/50 leading-relaxed">
                            Since video processing in the browser has high
                            overhead, this tool acts as a Real-Time Preview and
                            Sync Calibration. Use screen recording software
                            (like OBS) or standard device screen recording while
                            in fullscreen to capture your finalized perfectly
                            synced POV!
                          </p>
                        </div>
                      </div>
                    </TabsContent>
                    <TabsContent value="3d" className="h-[400px]">
                      <div className="glass-panel w-full h-full overflow-hidden rounded-xl">
                        <TrackPlot3D
                          telemetry={telemetry}
                          chartTime={chartTime}
                          syncOffset={syncOffset}
                        />
                      </div>
                    </TabsContent>
                  </Tabs>
                </CardContent>
              </Card>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
