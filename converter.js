
/**
 * REY AM TO CAPCUT
 * Converter Engine - Stage 1
 * Input  : REY_AM_INTERMEDIATE_V1 JSON
 * Output : REY_CAPCUT_TRANSLATION_V1
 *
 * This stage translates and maps the project structure.
 * It does NOT yet produce a verified importable CapCut draft.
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

function getChildren(node, tag) {
  if (!node || !Array.isArray(node.children)) return [];
  return node.children.filter(child => child.tag === tag);
}

function getChild(node, tag) {
  return getChildren(node, tag)[0] || null;
}

function parseNumber(value, fallback = 0) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function parseVector(value, fallback = [0, 0, 0]) {
  if (!value) return fallback;

  const result = String(value)
    .split(",")
    .map(item => Number(item.trim()));

  return result.every(Number.isFinite) ? result : fallback;
}

function translateKeyframes(node) {
  if (!node) return [];

  return getChildren(node, "kf").map(kf => ({
    time: parseNumber(kf.attributes?.t),
    value: kf.attributes?.v ?? null,
    easing: kf.attributes?.e ?? null
  }));
}

function translateTransform(object) {
  const transform = getChild(object, "transform");

  if (!transform) {
    return {
      position: [540, 960, 0],
      scale: [1, 1, 1],
      rotation: 0,
      keyframes: {}
    };
  }

  const location = getChild(transform, "location");
  const scale = getChild(transform, "scale");
  const rotation = getChild(transform, "rotation");

  return {
    position: parseVector(location?.attributes?.value),
    scale: parseVector(scale?.attributes?.value, [1, 1, 1]),
    rotation: parseNumber(rotation?.attributes?.value),
    keyframes: {
      position: translateKeyframes(location),
      scale: translateKeyframes(scale),
      rotation: translateKeyframes(rotation)
    }
  };
}

function translateEffect(effect) {
  const originalId = effect.attributes?.id || "unknown";
  const properties = getChildren(effect, "property").map(property => ({
    name: property.attributes?.name || "unknown",
    type: property.attributes?.type || "unknown",
    value: property.attributes?.value ?? null,
    keyframes: translateKeyframes(property)
  }));

  return {
    originalId,
    capcutMapping: SUPPORTED_EFFECTS[originalId] || null,
    supported: Boolean(SUPPORTED_EFFECTS[originalId]),
    properties
  };
}

function translateObject(object, index) {
  const attributes = object.attributes || {};
  const effects = getChildren(object, "effect");

  return {
    id: attributes.id || `object_${index + 1}`,
    name: attributes.label || `Object ${index + 1}`,
    type: object.tag || "unknown",
    startTime: parseNumber(attributes.startTime),
    endTime: parseNumber(attributes.endTime),
    duration: Math.max(
      0,
      parseNumber(attributes.endTime) - parseNumber(attributes.startTime)
    ),
    transform: translateTransform(object),
    effects: effects.map(translateEffect),
    media: {
      fillImage: attributes.fillImage || null,
      fillType: attributes.fillType || null,
      mediaFillMode: attributes.mediaFillMode || null
    }
  };
}

function convertAMProject(input) {
  if (!input || input.format !== "REY_AM_INTERMEDIATE_V1") {
    throw new Error("File JSON bukan format REY_AM_INTERMEDIATE_V1.");
  }

  const project = input.project || {};
  const objects = Array.isArray(input.objects) ? input.objects : [];

  const translatedObjects = objects.map((object, index) =>
    translateObject(object, index)
  );

  const allEffects = translatedObjects.flatMap(object => object.effects);

  return {
    format: "REY_CAPCUT_TRANSLATION_V1",
    converter: "REY AM TO CAPCUT",
    source: {
      fileName: input.fileName || "",
      format: input.format
    },
    project: {
      title: project.title || "REY PROJECT",
      width: parseNumber(project.width, 1080),
      height: parseNumber(project.height, 1920),
      fps: parseNumber(project.fps, 30),
      duration: parseNumber(project.totalTime),
      background: project.background || "#ff000000"
    },
    objects: translatedObjects,
    summary: {
      totalObjects: translatedObjects.length,
      totalKeyframes: translatedObjects.reduce(
        (total, object) =>
          total +
          Object.values(object.transform.keyframes).reduce(
            (sum, frames) => sum + frames.length,
            0
          ) +
          object.effects.reduce(
            (sum, effect) =>
              sum +
              effect.properties.reduce(
                (count, property) => count + property.keyframes.length,
                0
              ),
            0
          ),
        0
      ),
      totalEffects: allEffects.length,
      supportedEffects: allEffects.filter(effect => effect.supported).length,
      unsupportedEffects: allEffects.filter(effect => !effect.supported).length
    },
    unsupportedEffectList: [
      ...new Set(
        allEffects
          .filter(effect => !effect.supported)
          .map(effect => effect.originalId)
      )
    ]
  };
}

export { convertAMProject };
