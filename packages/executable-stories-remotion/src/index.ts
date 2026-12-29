export {
  captionAt,
  type Highlight,
  loadClips,
  type RecordingClip,
  RecordingScene,
  RecordingPlayer,
  recordingFrames,
  RecordingVideo,
  type RecordingVideoProps,
  stepAt,
  StoryRecordingVideo,
} from './RecordingVideo.js';

export {
  readingSeconds,
  type StoryScene,
  storyVideoFrames,
  type StoryVideoProps,
  storyVideoProps,
} from './props.js';

export {
  type Article,
  type ArticleTable,
  articleSteps,
  unmatchedQuotes,
  ArticleVideo,
  articleVideoFrames,
  type ArticleVideoProps,
} from './ArticleVideo.js';

export { StoryVideo } from './StoryVideo.js';
export { cursorAt, touchAt } from 'executable-stories-core/recording/cursor';
export { magnifyAt } from './magnify.js';
export { type Click, clipFrames, type ManifestStep, pageAt, type VideoManifest, zoomAt } from 'executable-stories-core/recording/zoom';
export { captionGroups } from 'executable-stories-core/recording/captions';
