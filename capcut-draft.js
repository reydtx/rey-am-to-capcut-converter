const makeId = () =>
  "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, c => {
    const r = Math.random() * 16 | 0;
    const v = c === "x" ? r : (r & 3 | 8);
    return v.toString(16);
  }).toUpperCase();

const toNumber = (value, fallback = 0) => {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
};

const toMicroseconds = value =>
  Math.max(0, Math.round(toNumber(value) * 1000));

function makeMaterials() {
  return {
    videos: [],
    audios: [],
    texts: [],
    stickers: [],
    video_effects: [],
    effects: [],
    filters: [],
    transitions: [],
    speeds: [],
    canvases: [],
    sound_channel_mappings: [],
    vocal_separations: [],
    material_colors: [],
    placeholder_infos: [],
    common_masks: [],
    masks: [],
    manual_deformations: [],
    smart_crops: [],
    audio_fades: [],
    beats: []
  };
}

function makeSegment(object, materialId, index, fps) {
  const start = toMicroseconds(object.startTime);
  const end = toMicroseconds(object.endTime);
  const duration = Math.max(1, end - start);

  const position = object.transform?.position || [540, 960, 0];
  const scale = object.transform?.scale || [1, 1, 1];

  const scaleX = toNumber(scale[0], 1);
  const scaleY = toNumber(scale[1], scaleX);

  return {
    id: makeId(),
    material_id: materialId,
    raw_segment_id: makeId(),

    target_timerange: {
      start,
      duration
    },

    source_timerange: {
      start: 0,
      duration
    },

    speed: 1,
    volume: 1,
    visible: true,
    reverse: false,

    clip: {
      alpha: 1,
      rotation: toNumber(object.transform?.rotation),
      scale: {
        x: scaleX,
        y: scaleY
      },
      transform: {
        x: toNumber(position[0], 540) - 540,
        y: toNumber(position[1], 960) - 960
      },
      flip: {
        horizontal: false,
        vertical: false
      }
    },

    render_index: 15000 + index,
    track_render_index: index,
    track_attribute: 0,
    extra_material_refs: [],
    common_keyframes: [],
    keyframe_refs: []
  };
}

function buildCapCutDraft(translated) {
  if (
    !translated ||
    translated.format !== "REY_CAPCUT_TRANSLATION_V1"
  ) {
    throw new Error("Hasil terjemahan REY tidak ditemukan.");
  }

  const project = translated.project || {};
  const objects = Array.isArray(translated.objects)
    ? translated.objects
    : [];

  const width = toNumber(project.width, 1080);
  const height = toNumber(project.height, 1920);
  const fps = toNumber(project.fps, 30);
  const duration = toMicroseconds(project.duration);

  const materials = makeMaterials();
  const segments = [];

  objects.forEach((object, index) => {
    const materialId = makeId();

    const start = toMicroseconds(object.startTime);
    const end = toMicroseconds(object.endTime);
    const clipDuration = Math.max(1, end - start);

    materials.videos.push({
      id: materialId,
      type: "photo",
      material_name: `REY_PHOTO_${index + 1}.jpg`,
      path: `REY_MEDIA/REY_PHOTO_${index + 1}.jpg`,
      duration: Math.max(duration, clipDuration),
      width,
      height,
      has_audio: false,
      is_placeholder: true
    });

    segments.push(
      makeSegment(object, materialId, index, fps)
    );
  });

  const videoTrack = {
    id: makeId(),
    type: "video",
    name: "REY PHOTO REPLACEMENT",
    is_default_name: false,
    attribute: 0,
    flag: 0,
    segments
  };

  return {
    id: makeId(),
    name: project.title || "REY AM TO CAPCUT",
    duration,
    fps,

    canvas_config: {
      width,
      height,
      ratio: width === 1080 && height === 1920
        ? "9:16"
        : "original"
    },

    color_space: 0,
    tracks: [videoTrack],
    materials,

    platform: {
      app_source: "cc",
      app_version: "20.5.0",
      os: "android"
    },

    last_modified_platform: {
      app_source: "cc",
      app_version: "20.5.0",
      os: "android"
    },

    create_time: Math.floor(Date.now() / 1000),
    update_time: Math.floor(Date.now() / 1000),
    free_render_index_mode_on: false,

    keyframes: {
      videos: [],
      audios: [],
      texts: [],
      effects: [],
      filters: [],
      stickers: [],
      adjusts: [],
      handwrites: []
    },

    keyframe_graph_list: [],
    cover: null,
    extra_info: null,
    new_version: null
  };
}

export { buildCapCutDraft };
