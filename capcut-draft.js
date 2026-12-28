
const makeId = () =>
  "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, c => {
    const r = Math.random() * 16 | 0;
    const v = c === "x" ? r : (r & 3 | 8);
    return v.toString(16).toUpperCase();
  });

const num = (value, fallback = 0) => {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
};

const us = value =>
  Math.max(0, Math.round(num(value) * 1000));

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

function makeKeyframe(propertyType, frames, segmentDuration) {
  const mapped = frames
    .map(frame => ({
      time: us(frame.time),
      value: frame.value
    }))
    .filter(frame =>
      frame.time >= 0 &&
      frame.time <= segmentDuration
    )
    .sort((a, b) => a.time - b.time);

  if (!mapped.length) return null;

  return {
    id: makeId(),
    property_type: propertyType,
    material_id: "",

    keyframe_list: mapped.map(frame => ({
      id: makeId(),
      time_offset: frame.time,
      values: frame.value,
      curveType: "Line",
      graphID: "",
      string_value: "",
      left_control: {
        x: 0,
        y: 0
      },
      right_control: {
        x: 0,
        y: 0
      }
    }))
  };
}

function makeCommonKeyframes(object, segmentDuration) {
  const result = [];
  const groups = object.transform?.keyframes || [];

  for (const group of groups) {
    const frames = group.frames || [];

    if (group.property === "scale") {
      const xFrames = frames.map(frame => ({
        time: frame.time,
        value: [num(frame.value[0], 1)]
      }));

      const yFrames = frames.map(frame => ({
        time: frame.time,
        value: [num(frame.value[1], 1)]
      }));

      const x = makeKeyframe(
        "KFTypeScaleX",
        xFrames,
        segmentDuration
      );

      const y = makeKeyframe(
        "KFTypeScaleY",
        yFrames,
        segmentDuration
      );

      if (x) result.push(x);
      if (y) result.push(y);
    }

    if (group.property === "position") {
      const xFrames = frames.map(frame => ({
        time: frame.time,
        value: [
          (num(frame.value[0], 540) - 540) / 540
        ]
      }));

      const yFrames = frames.map(frame => ({
        time: frame.time,
        value: [
          (num(frame.value[1], 960) - 960) / 960
        ]
      }));

      const x = makeKeyframe(
        "KFTypePositionX",
        xFrames,
        segmentDuration
      );

      const y = makeKeyframe(
        "KFTypePositionY",
        yFrames,
        segmentDuration
      );

      if (x) result.push(x);
      if (y) result.push(y);
    }

    if (group.property === "rotation") {
      const item = makeKeyframe(
        "KFTypeRotation",
        frames.map(frame => ({
          time: frame.time,
          value: [num(frame.value[0])]
        })),
        segmentDuration
      );

      if (item) result.push(item);
    }

    if (group.property === "opacity") {
      const item = makeKeyframe(
        "KFTypeAlpha",
        frames.map(frame => ({
          time: frame.time,
          value: [num(frame.value[0], 1)]
        })),
        segmentDuration
      );

      if (item) result.push(item);
    }
  }

  return result;
}

function makeSegment(object, materialId, index) {
  const start = us(object.startTime);
  const end = us(object.endTime);
  const duration = Math.max(1, end - start);

  const position = object.transform?.position || [540, 960, 0];
  const scale = object.transform?.scale || [1, 1, 1];

  const scaleX = num(scale[0], 1);
  const scaleY = num(scale[1], scaleX);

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
      alpha: num(object.transform?.opacity, 1),
      rotation: num(object.transform?.rotation, 0),

      scale: {
        x: scaleX,
        y: scaleY
      },

      transform: {
        x: (num(position[0], 540) - 540) / 540,
        y: (num(position[1], 960) - 960) / 960
      },

      flip: {
        horizontal: scaleX < 0,
        vertical: scaleY < 0
      }
    },

    render_index: 15000 + index,
    track_render_index: index,
    track_attribute: 0,

    extra_material_refs: [],

    common_keyframes: makeCommonKeyframes(
      object,
      duration
    ),

    keyframe_refs: []
  };
}

function buildCapCutDraft(translated) {
  if (
    !translated ||
    translated.format !== "REY_CAPCUT_TRANSLATION_V3"
  ) {
    throw new Error(
      "Format V3 tidak ditemukan. Periksa converter.js."
    );
  }

  const project = translated.project || {};
  const objects = translated.objects || [];

  const photoObjects = objects.filter(
    object => object.isPhotoSlot
  );

  if (!photoObjects.length) {
    throw new Error("Tidak ditemukan slot foto.");
  }

  const width = num(project.width, 1080);
  const height = num(project.height, 1920);
  const fps = num(project.fps, 30);
  const duration = us(project.duration);

  const materials = makeMaterials();
  const tracks = [];

  photoObjects.forEach((object, index) => {
    const materialId = makeId();

    materials.videos.push({
      id: materialId,
      type: "photo",
      material_name: `REY_PHOTO_${index + 1}.jpg`,
      path: `REY_MEDIA/REY_PHOTO_${index + 1}.jpg`,
      duration: Math.max(
        duration,
        us(object.endTime)
      ),
      width,
      height,
      has_audio: false,
      is_placeholder: true
    });

    const segment = makeSegment(
      object,
      materialId,
      index
    );

    tracks.push({
      id: makeId(),
      type: "video",
      name: `REY LAYER ${index + 1}`,
      is_default_name: false,
      attribute: 0,
      flag: 0,
      segments: [segment]
    });
  });

  const now = Math.floor(Date.now() / 1000);

  return {
    id: makeId(),
    name: project.title || "REY AM TO CAPCUT",
    duration,
    fps,

    canvas_config: {
      width,
      height,
      ratio:
        width === 1080 && height === 1920
          ? "9:16"
          : "original"
    },

    color_space: 0,
    tracks,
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

    create_time: now,
    update_time: now,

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
    new_version: null,

    rey_conversion_report: {
      source: "Alight Motion XML",
      version: "V3",
      photo_layers: photoObjects.length,
      audio_detected: translated.audioSources?.length || 0,
      audio_imported: false,
      unsupported_effects: translated.effectCounts || {},
      note: "Audio media files and Alight Motion effects require separate compatibility handling."
    }
  };
}

export { buildCapCutDraft };
