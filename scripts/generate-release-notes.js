import { execSync } from 'child_process';
import fs from 'fs';
import path from 'path';

async function getPreviousTag() {
  const repo = 'JLeshnick/Coaster-Telemetry-Video-Overlay';
  const url = `https://api.github.com/repos/${repo}/releases`;
  
  try {
    const headers = {
      'User-Agent': 'release-notes-generator'
    };
    if (process.env.GITHUB_TOKEN) {
      headers['Authorization'] = `Bearer ${process.env.GITHUB_TOKEN}`;
    }
    const response = await fetch(url, { headers });
    if (response.ok) {
      const releases = await response.json();
      // Find the latest release that was successfully published and is not a fallback/empty release
      const latestGoodRelease = releases.find(r => 
        !r.draft && 
        !r.prerelease && 
        r.body && 
        !r.body.includes('Initial release reference')
      );
      if (latestGoodRelease) {
        console.log(`Found latest successfully published release tag on GitHub: ${latestGoodRelease.tag_name}`);
        return latestGoodRelease.tag_name;
      }
    } else {
      console.log(`GitHub API returned status ${response.status}. Falling back to git describe.`);
    }
  } catch (err) {
    console.log('Failed to fetch releases from GitHub API, falling back to git describe:', err.message);
  }

  try {
    // Fallback: Finds the closest tag before HEAD
    const tag = execSync('git describe --tags --abbrev=0 HEAD^', { encoding: 'utf8' }).trim();
    return tag;
  } catch (err) {
    console.log('No previous tag found via git describe:', err.message);
    return null;
  }
}

function getCommitLogs(prevTag) {
  try {
    const range = prevTag ? `${prevTag}..HEAD` : 'HEAD~10..HEAD'; // Fallback to last 10 commits if no previous tag
    const logOutput = execSync(`git log ${range} --pretty=format:"%s%n%b%n---COMMIT---"`, { encoding: 'utf8' });
    
    const rawCommits = logOutput
      .split('---COMMIT---')
      .map(c => c.trim())
      .filter(Boolean);
      
    return rawCommits.map(c => {
      const lines = c.split('\n');
      const subject = lines[0];
      const body = lines.slice(1).join('\n');
      return { subject, body };
    });
  } catch (err) {
    console.error('Error getting commit logs:', err.message);
    return [];
  }
}

async function generateReleaseNotes() {
  const prevTag = await getPreviousTag();
  const commits = getCommitLogs(prevTag);
  
  const features = [];
  const fixes = [];
  const perf = [];
  const maintenance = [];
  const breaking = [];
  
  commits.forEach(({ subject, body }) => {
    // Skip version bump commits to keep release notes clean
    if (subject.startsWith('chore: bump version to')) {
      return;
    }

    const isBreaking = subject.includes('!') || body.includes('BREAKING CHANGE');
    
    const formattedCommit = `- ${subject}`;
    
    if (isBreaking) {
      breaking.push(formattedCommit);
    } else if (subject.match(/^feat(\(.*\))?:/i)) {
      features.push(formattedCommit);
    } else if (subject.match(/^fix(\(.*\))?:/i)) {
      fixes.push(formattedCommit);
    } else if (subject.match(/^perf(\(.*\))?:/i)) {
      perf.push(formattedCommit);
    } else {
      // Group chores, refactors, docs, etc. under maintenance
      maintenance.push(formattedCommit);
    }
  });
  
  let md = '';
  
  // Title / Tag
  let currentTag = process.env.GITHUB_REF_NAME || '';
  if (!currentTag || currentTag === 'main' || currentTag === 'master') {
    try {
      const pkg = JSON.parse(fs.readFileSync('package.json', 'utf8'));
      currentTag = `v${pkg.version}`;
    } catch (err) {
      currentTag = 'Release';
    }
  }
  md += `# Coaster HUD Studio ${currentTag}\n\n`;
  
  md += `## 🚀 What's New\n\n`;
  
  let hasUpdates = false;
  
  if (breaking.length > 0) {
    md += `### ⚠️ Breaking Changes\n`;
    breaking.forEach(c => md += `${c}\n`);
    md += `\n`;
    hasUpdates = true;
  }
  
  if (features.length > 0) {
    md += `### ✨ New Features\n`;
    features.forEach(c => md += `${c}\n`);
    md += `\n`;
    hasUpdates = true;
  }
  
  if (fixes.length > 0) {
    md += `### 🐛 Bug Fixes\n`;
    fixes.forEach(c => md += `${c}\n`);
    md += `\n`;
    hasUpdates = true;
  }
  
  if (perf.length > 0) {
    md += `### ⚡ Performance Improvements\n`;
    perf.forEach(c => md += `${c}\n`);
    md += `\n`;
    hasUpdates = true;
  }
  
  if (maintenance.length > 0) {
    md += `### ⚙️ Maintenance & Tooling\n`;
    maintenance.forEach(c => md += `${c}\n`);
    md += `\n`;
    hasUpdates = true;
  }
  
  if (!hasUpdates) {
    md += `- Initial release reference and automated packaging setup.\n\n`;
  }
  
  md += `---\n\n`;
  
  // App Description
  md += `## ℹ️ About Coaster HUD Studio\n\n`;
  md += `**Coaster HUD Studio** is a cross-platform desktop and web application for overlaying real-time telemetry data on roller coaster POV videos. Built specifically to pair with records from Ray-Ban Meta glasses and iPhone's **Coaster Logger** sensor exports, it syncs telemetry data and builds visual overlays showing speed, G-forces, altitude, heart rate, orientation, track maps, and more.\n\n`;
  
  md += `### 🌟 Key Features\n`;
  md += `- **Robust Sensor Fusion**: Merges high-frequency (100Hz) accelerometer data and AHRS orientation quaternions (\`Orientation.csv\`) with GPS and barometric altitude to calculate highly accurate fused velocity, 3D tracking, and directional G-forces (lateral, longitudinal, vertical).\n`;
  md += `- **Dual-GPS Source Merging**: Automatically aligns watch GPS telemetry (\`WatchLocation.csv\`) and phone GPS data (\`Location.csv\`), correcting timing offsets using epoch timestamps.\n`;
  md += `- **Interactive 5-Step Workflow**: Wizard-based interface guiding you through Project Start, File Upload, Syncing, Gauge Customization (Docked, Freeform, Grid layouts), and Rendering.\n`;
  md += `- **Deterministic Video Export**: Renders high-quality video exports with backdrop blur (glassmorphism) and audio tracks via embedded WebAssembly/FFmpeg.\n`;
  md += `- **Project Persistence**: Automatically saves and restores project configurations locally using IndexedDB.\n\n`;
  
  md += `### 📦 Installation\n`;
  md += `- **macOS**: Download \`Coaster-HUD-Studio-<version>-arm64.dmg\`, open it, and drag the app to your Applications folder.\n`;
  md += `- **Windows**: Run the \`Coaster-HUD-Studio Setup <version>.exe\` installer.\n\n`;
  md += `*Note: The desktop app includes automatic background updates on startup using electron-updater. Please keep the update metadata files (.yml and .blockmap) uploaded to ensure auto-update continues to work smoothly.*`;
  
  fs.writeFileSync('release_notes.md', md);
  console.log('Successfully generated release_notes.md');
}

generateReleaseNotes().catch(err => {
  console.error('Error generating release notes:', err);
  process.exit(1);
});
