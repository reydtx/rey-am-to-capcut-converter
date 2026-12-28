
const makeId = () =>
  "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(
    /[xy]/g,
    c => {
      const r = Math.random() * 16 | 0;
      const v = c === "x" ? r : (r & 3 | 8);
      return v.toString(16).toUpperCase();
    }
  );

const us = ms => Math.round(Number(ms || 0) * 1000);

const clamp = (value, min, max) =>
  Math.min(max, Math.max(min, Number(value) || 0));

function makeKeyframe(propertyType, time, values) {
  const value = Array.isArray(values) ? values : [values];

  return {
    id: makeId(),
    keyframe_type: propertyType,
    time_offset: us(time),
    values: value.map(Number),
    curveType: "LINEAR"
  };
}

function makeMaterial(id, path, width, height, duration) {
  return {
    id,
    material_name: "REY PHOTO",
    path,
    type: "photo",
    width,
    height,
    duration,
    extra_type_option: 0,
    crop: {
      upper_left_x: 0,
      upper_left_y: 0,
      upper_right_x: 1,
      upper_right_y: 0,
      lower_left_x: 0,
      lower_left_y: 1,
      lower_right_x: 1,
      lower_right_y: 1
    }
  };
}

function makeSegment(object, materialId, duration) {
  const start = Math.max(0, object.startTime);
  const end = Math.max(start, object.endTime);
  const clipDuration = Math.max(1, end - start);

  const transform = object.transform || {};
  const position = transform.position || [540, 960, 0];
  const scale = transform.scale || [1, 1, 1];

  const keyframes = [];

  (transform.keyframes || []).forEach(group => {
    group.frames.forEach(frame => {
      const value = frame.value || [];

      if (group.property === "scale") {
        keyframes.push(
          makeKeyframe(
            "KFTypeScaleX",
            frame.time,
            value[0] ?? 1
          ),
          makeKeyframe(
            "KFTypeScaleY",
            frame.time,
            value[1] ?? value[0] ?? 1
          )
        );
      }

      if (group.property === "position") {
        keyframes.push(
          makeKeyframe(
            "KFTypePositionX",
            frame.time,
            ((value[0] ?? 540) - 540) / 540
          ),
          makeKeyframe(
            "KFTypePositionY",
            frame.time,
            ((value[1] ?? 960) - 960) / 960
          )
        );
      }

      if (group.property === "rotation") {
        keyframes.push(
          makeKeyframe(
            "KFTypeRotation",
            frame.time,
            value[0] ?? 0
          )
        );
      }

      if (group.property === "opacity") {
        keyframes.push(
          makeKeyframe(
            "KFTypeAlpha",
            frame.time,
            clamp(value[0] ?? 1, 0, 1)
          )
        );
      }
    });
  });

  const segment = {
    id: makeId(),
    material_id: materialId,
    source_timerange: {
      start: 0,
      duration: us(clipDuration)
    },
    target_timerange: {
      start: us(start),
      duration: us(clipDuration)
    },
    render_index: object.index,
    speed: 1,
    volume: 1,
    visible: true,
    extra_material_refs: [],
    clip: {
      scale: {
        x: Number(scale[0] ?? 1),
        y: Number(scale[1] ?? scale[0] ?? 1)
      },
      transform: {
        x: ((position[0] ?? 540) - 540) / 540,
        y: ((position[1] ?? 960) - 960) / 960
      },
      rotation: Number(transform.rotation || 0),
      alpha: clamp(transform.opacity ?? 1, 0, 1)
    },
    common_keyframes: keyframes
  };

  return segment;
}

function makeAudioMaterial(audioPath, duration) {
  return {
    id: makeId(),
    name: "REY AUDIO",
    path: audioPath,
    type: "extract_music",
    duration,
    local_material_id: makeId(),
    category_name: "local",
    category_id: "local"
  };
}

function buildCapCutDraft(translated, includeAudio = false) {
  if (
    !translated ||
    translated.format !== "REY_CAPCUT_TRANSLATION_V3"
  ) {
    throw new Error("Data konversi tidak valid.");
  }

  const project = translated.project;
  const materials = {
    videos: [],
    audios: [],
    images: [],
    texts: [],
    effects: [],
    stickers: [],
    transitions: [],
    speeds: [],
    masks: [],
    sound_channel_mappings: []
  };

  const tracks = [];

  let renderIndex = 1;

  translated.objects
    .filter(object => object.isPhotoSlot)
    .forEach(object => {
      const materialId = makeId();
      const materialPath =
        `REY_MEDIA/REY_PHOTO_${String(object.index).padStart(2, "0")}.jpg`;

      materials.images.push(
        makeMaterial(
          materialId,
          materialPath,
          project.width,
          project.height,
          us(object.endTime - object.startTime)
        )
      );

      const segment = makeSegment(
        object,
        materialId,
        project.duration
      );

      segment.render_index = renderIndex++;

      tracks.push({
        id: makeId(),
        type: "video",
        name: `REY PHOTO ${object.index}`,
        is_default_name: false,
        attribute: 0,
        flag: 0,
        segments: [segment]
      });
    });

  let audioMaterialId = null;

  if (includeAudio && translated.audioSources.length > 0) {
    const audioPath = "REY_MEDIA/REY_AUDIO_1.mp3";
    const audioDuration = us(project.duration);

    const audioMaterial = makeAudioMaterial(
      audioPath,
      audioDuration
    );

    audioMaterialId = audioMaterial.id;
    materials.audios.push(audioMaterial);

    tracks.push({
      id: makeId(),
      type: "audio",
      name: "REY AUDIO",
      is_default_name: false,
      attribute: 0,
      flag: 0,
      segments: [
        {
          id: makeId(),
          material_id: audioMaterialId,
          source_timerange: {
            start: 0,
            duration: audioDuration
          },
          target_timerange: {
            start: 0,
            duration: audioDuration
          },
          volume: 1,
          speed: 1,
          extra_material_refs: [],
          render_index: renderIndex++
        }
      ]
    });
  }

  const draft = {
    id: makeId(),
    version: 360000,
    name: project.title,
    width: project.width,
    height: project.height,
    fps: project.fps,
    duration: us(project.duration),
    create_time: Math.floor(Date.now() / 1000),
    update_time: Math.floor(Date.now() / 1000),
    tracks,
    materials,
    keyframes: {
      videos: [],
      audios: [],
      texts: []
    },
    canvas_config: {
      ratio: "original",
      background: {
        color: project.background || "#ff000000"
      }
    },
    config: {
      video_mute: false,
      extract_audio_last_index: 1
    },
    platform: {
      os: "android"
    },
    rey_conversion_report: {
      converter: "REY AM TO CAPCUT V4",
      originalObjects: translated.summary.totalObjects,
      photoTracks: tracks.filter(t => t.type === "video").length,
      audioIncluded: Boolean(audioMaterialId),
      sourceEffects: translated.effectCounts,
      unsupportedEffects: Object.keys(translated.effectCounts),
      note: "Format CapCut eksperimental; perlu diuji di CapCut Android."
    }
  };

  return {
    draft,
    materials,
    audioMaterialId
  };
}

export { buildCapCutDraft };
