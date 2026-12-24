
/**
 * REY AM TO CAPCUT
 * XML Translator V2
 */

const EFFECT_MAP = {
  tile: "tile",
  motionblur4: "motion_blur",
  motionblur2: "motion_blur",
  motionblur3: "motion_blur",
  exposure: "exposure",
  lift: "brightness",
  wipe2: "wipe",
  lumakey3: "chroma_key",
  swing2: "swing",
  oscillate: "oscillate",
  oscillate3: "oscillate",
  randomdisplace: "displacement",
  wavewarp2: "wave_warp",
  turbulentdisplace: "displacement",
  gaussianblur: "blur",
  circularripple2: "ripple",
  blink2: "blink",
  transform: "transform"
};

function num(value, fallback = 0) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function children(node, tag) {
  return (node?.children || []).filter(x => x.tag === tag);
}

function child(node, tag) {
  return children(node, tag)[0] || null;
}

function vector(value, fallback) {
  if (!value) return fallback;

  const values = String(value)
    .split(",")
    .map(x => Number(x.trim()));

  return values.every(Number.isFinite) ? values : fallback;
}

function frames(node) {
  return children(node, "kf").map(k => ({
    time: num(k.attributes?.t),
    value: k.attributes?.v ?? null,
    easing: k.attributes?.e ?? null
  }));
}

function transformData(object) {
  const t = child(object, "transform");

  if (!t) {
    return {
      position: [540, 960, 0],
      scale: [1, 1, 1],
      rotation: 0,
      opacity: 1,
      keyframes: {
        position: [],
        scale: [],
        rotation: [],
        opacity: []
      }
    };
  }

  const location = child(t, "location");
  const scale = child(t, "scale");
  const rotation = child(t, "rotation");
  const opacity = child(t, "opacity");

  return {
    position: vector(
      location?.attributes?.value,
      [540, 960, 0]
    ),
    scale: vector(
      scale?.attributes?.value,
      [1, 1, 1]
    ),
    rotation: num(rotation?.attributes?.value),
    opacity: num(opacity?.attributes?.value, 1),

    keyframes: {
      position: frames(location),
      scale: frames(scale),
      rotation: frames(rotation),
      opacity: frames(opacity)
    }
  };
}

function effectData(effect) {
  const id = effect.attributes?.id || "unknown";
  const shortName = id.split(".").pop();

  return {
    originalId: id,
    name: shortName,
    mapping: EFFECT_MAP[shortName] || null,
    supported: Boolean(EFFECT_MAP[shortName]),
    hidden: effect.attributes?.hidden === "true",

    properties: children(effect, "property").map(p => ({
      name: p.attributes?.name || "unknown",
      type: p.attributes?.type || "unknown",
      value: p.attributes?.value ?? null,
      keyframes: frames(p)
    }))
  };
}

function objectData(entry, index) {
  const object = entry.data || entry;
  const a = object.attributes || {};

  const fillType = a.fillType || "unknown";
  const isMedia = fillType === "media";
  const fillImage = a.fillImage || null;

  const effects = children(object, "effect").map(effectData);
  const transform = transformData(object);

  return {
    id: a.id || `object_${index + 1}`,
    name: a.label || `Object ${index + 1}`,
    type: object.tag || "unknown",

    startTime: num(a.startTime),
    endTime: num(a.endTime),
    duration: Math.max(
      0,
      num(a.endTime) - num(a.startTime)
    ),

    fillType,
    fillImage,
    mediaFillMode: a.mediaFillMode || "fill",

    isMedia,
    isPhotoSlot: isMedia && Boolean(fillImage),

    transform,
    effects,

    properties: children(object, "property").map(p => ({
      name: p.attributes?.name || "",
      type: p.attributes?.type || "",
      value: p.attributes?.value ?? null,
      keyframes: frames(p)
    }))
  };
}

function convertAMProject(input) {
  if (input?.format !== "REY_AM_INTERMEDIATE_V1") {
    throw new Error("Format XML perantara tidak cocok.");
  }

  const project = input.project || {};
  const source = Array.isArray(input.objects)
    ? input.objects
    : [];

  if (!source.length) {
    throw new Error("Tidak ditemukan objek dalam XML.");
  }

  const objects = source.map(objectData);

  const photoObjects = objects.filter(x => x.isPhotoSlot);
  const allEffects = objects.flatMap(x => x.effects);

  const unsupported = [
    ...new Set(
      allEffects
        .filter(x => !x.supported)
        .map(x => x.originalId)
    )
  ];

  return {
    format: "REY_CAPCUT_TRANSLATION_V2",
    converter: "REY AM TO CAPCUT",

    source: {
      fileName: input.fileName || "",
      format: input.format
    },

    project: {
      title: project.title || "REY PROJECT",
      width: num(project.width, 1080),
      height: num(project.height, 1920),
      fps: num(project.fps, 30),
      duration: num(project.totalTime),
      background: project.background || "#ff000000"
    },

    objects,

    summary: {
      totalObjects: objects.length,
      photoSlots: photoObjects.length,
      nonPhotoObjects: objects.length - photoObjects.length,
      totalKeyframes: objects.reduce((sum, x) => {
        const transformFrames = Object.values(
          x.transform.keyframes
        ).reduce((n, list) => n + list.length, 0);

        const effectFrames = x.effects.reduce(
          (n, e) => n + e.properties.reduce(
            (m, p) => m + p.keyframes.length,
            0
          ),
          0
        );

        return sum + transformFrames + effectFrames;
      }, 0),

      totalEffects: allEffects.length,
      supportedEffects: allEffects.filter(x => x.supported).length,
      unsupportedEffects: allEffects.filter(x => !x.supported).length
    },

    unsupportedEffectList: unsupported
  };
}

export { convertAMProject };
