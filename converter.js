
/**
 * REY AM TO CAPCUT
 * Converter Engine Stage 1
 * Input: REY_AM_INTERMEDIATE_V1
 * Output: REY_CAPCUT_TRANSLATION_V1
 */

const SUPPORTED_EFFECTS = {
  "com.alightcreative.effects.tile": "tile",
  "com.alightcreative.effects.motionblur4": "motion_blur",
  "com.alightcreative.effects.motionblur2": "motion_blur",
  "com.alightcreative.effects.exposure": "exposure",
  "com.alightcreative.effects.lift": "brightness",
  "com.alightcreative.effects.wipe2": "wipe",
  "com.alightcreative.effects.lumakey3": "chroma_key",
  "com.alightcreative.effects.swing2": "swing",
  "com.alightcreative.effects.oscillate": "oscillate",
  "com.alightcreative.effects.oscillate3": "oscillate",
  "com.alightcreative.effects.randomdisplace": "displacement",
  "com.alightcreative.effects.wavewarp2": "wave_warp",
  "com.alightcreative.effects.turbulentdisplace": "displacement"
};

function childrenOf(node, tag) {
  if (!node || !Array.isArray(node.children)) return [];
  return node.children.filter(child => child.tag === tag);
}

function childOf(node, tag) {
  return childrenOf(node, tag)[0] || null;
}

function number(value, fallback = 0) {
  const result = Number(value);
  return Number.isFinite(result) ? result : fallback;
}

function vector(value, fallback = [0, 0, 0]) {
  if (!value) return fallback;

  const result = String(value)
    .split(",")
    .map(item => Number(item.trim()));

  return result.every(Number.isFinite) ? result : fallback;
}

function keyframesOf(node) {
  if (!node) return [];

  return childrenOf(node, "kf").map(frame => ({
    time: number(frame.attributes?.t),
    value: frame.attributes?.v ?? null,
    easing: frame.attributes?.e ?? null
  }));
}

function translateTransform(object) {
  const transform = childOf(object, "transform");

  if (!transform) {
    return {
      position: [540, 960, 0],
      scale: [1, 1, 1],
      rotation: 0,
      keyframes: {
        position: [],
        scale: [],
        rotation: []
      }
    };
  }

  const location = childOf(transform, "location");
  const scale = childOf(transform, "scale");
  const rotation = childOf(transform, "rotation");

  return {
    position: vector(location?.attributes?.value),
    scale: vector(scale?.attributes?.value, [1, 1, 1]),
    rotation: number(rotation?.attributes?.value),
    keyframes: {
      position: keyframesOf(location),
      scale: keyframesOf(scale),
      rotation: keyframesOf(rotation)
    }
  };
}

function translateEffect(effect) {
  const originalId = effect.attributes?.id || "unknown";

  const properties = childrenOf(effect, "property").map(property => ({
    name: property.attributes?.name || "unknown",
    type: property.attributes?.type || "unknown",
    value: property.attributes?.value ?? null,
    keyframes: keyframesOf(property)
  }));

  return {
    originalId,
    capcutMapping: SUPPORTED_EFFECTS[originalId] || null,
    supported: Boolean(SUPPORTED_EFFECTS[originalId]),
    properties
  };
}

function translateObject(entry, index) {
  // Data objek berada di dalam entry.data
  const object = entry.data || entry;
  const attributes = object.attributes || {};

  const effects = childrenOf(object, "effect")
    .map(translateEffect);

  return {
    id: attributes.id || `object_${index + 1}`,
    name: attributes.label || `Object ${index + 1}`,
    type: object.tag || "unknown",

    startTime: number(attributes.startTime),
    endTime: number(attributes.endTime),

    duration: Math.max(
      0,
      number(attributes.endTime) - number(attributes.startTime)
    ),

    transform: translateTransform(object),
    effects,

    media: {
      fillImage: attributes.fillImage || null,
      fillType: attributes.fillType || null,
      mediaFillMode: attributes.mediaFillMode || null
    }
  };
}

function countKeyframes(objects) {
  return objects.reduce((total, object) => {
    const transformFrames = Object.values(
      object.transform.keyframes
    ).reduce((sum, frames) => sum + frames.length, 0);

    const effectFrames = object.effects.reduce(
      (sum, effect) =>
        sum + effect.properties.reduce(
          (count, property) => count + property.keyframes.length,
          0
        ),
      0
    );

    return total + transformFrames + effectFrames;
  }, 0);
}

function convertAMProject(input) {
  if (!input || input.format !== "REY_AM_INTERMEDIATE_V1") {
    throw new Error(
      "Format JSON tidak cocok. Gunakan hasil analisis XML REY."
    );
  }

  const project = input.project || {};
  const sourceObjects = Array.isArray(input.objects)
    ? input.objects
    : [];

  const objects = sourceObjects.map(translateObject);
  const allEffects = objects.flatMap(object => object.effects);

  const unsupportedEffects = [
    ...new Set(
      allEffects
        .filter(effect => !effect.supported)
        .map(effect => effect.originalId)
    )
  ];

  return {
    format: "REY_CAPCUT_TRANSLATION_V1",
    converter: "REY AM TO CAPCUT",

    source: {
      fileName: input.fileName || "",
      format: input.format
    },

    project: {
      title: project.title || "REY PROJECT",
      width: number(project.width, 1080),
      height: number(project.height, 1920),
      fps: number(project.fps, 30),
      duration: number(project.totalTime),
      background: project.background || "#ff000000"
    },

    objects,

    summary: {
      totalObjects: objects.length,
      totalKeyframes: countKeyframes(objects),
      totalEffects: allEffects.length,
      supportedEffects: allEffects.filter(
        effect => effect.supported
      ).length,
      unsupportedEffects: allEffects.filter(
        effect => !effect.supported
      ).length
    },

    unsupportedEffectList: unsupportedEffects
  };
}

export { convertAMProject };
