
const number = (value, fallback = 0) => {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
};

const vector = (value, fallback = [0, 0, 0]) => {
  if (!value) return fallback;
  const result = value.split(",").map(v => number(v.trim()));
  return result.length ? result : fallback;
};

function getChild(element, tag) {
  return Array.from(element.children).find(
    child => child.tagName === tag
  ) || null;
}

function getKeyframes(element) {
  if (!element) return [];

  return Array.from(element.children)
    .filter(child => child.tagName === "kf")
    .map(kf => ({
      time: number(kf.getAttribute("t")),
      value: vector(kf.getAttribute("v"), [
        number(kf.getAttribute("v"))
      ]),
      easing: kf.getAttribute("e") || ""
    }));
}

function getStaticValue(element, fallback) {
  if (!element) return fallback;

  const value = element.getAttribute("value");
  if (!value) return fallback;

  return vector(value, fallback);
}

function getTransform(shape) {
  const transform = getChild(shape, "transform");

  if (!transform) {
    return {
      position: [540, 960, 0],
      scale: [1, 1, 1],
      rotation: 0,
      opacity: 1,
      keyframes: []
    };
  }

  const location = getChild(transform, "location");
  const scale = getChild(transform, "scale");
  const rotation = getChild(transform, "rotation");
  const opacity = getChild(transform, "opacity");

  const position = getStaticValue(
    location,
    [540, 960, 0]
  );

  const scaleValue = getStaticValue(
    scale,
    [1, 1, 1]
  );

  const rotationValue = getStaticValue(
    rotation,
    [0]
  );

  const opacityValue = getStaticValue(
    opacity,
    [1]
  );

  return {
    position,
    scale: scaleValue,
    rotation: rotationValue[0] ?? 0,
    opacity: opacityValue[0] ?? 1,

    keyframes: [
      {
        property: "scale",
        frames: getKeyframes(scale)
      },
      {
        property: "position",
        frames: getKeyframes(location)
      },
      {
        property: "rotation",
        frames: getKeyframes(rotation)
      },
      {
        property: "opacity",
        frames: getKeyframes(opacity)
      }
    ].filter(item => item.frames.length > 0)
  };
}

function getEffects(shape) {
  return Array.from(shape.children)
    .filter(child => child.tagName === "effect")
    .map(effect => ({
      id: effect.getAttribute("id") || "unknown",
      properties: Array.from(effect.children)
        .filter(child => child.tagName === "property")
        .map(property => ({
          name: property.getAttribute("name"),
          type: property.getAttribute("type"),
          value: property.getAttribute("value"),
          keyframes: getKeyframes(property)
        }))
    }));
}

function convertAMProject(intermediate) {
  if (
    !intermediate ||
    intermediate.format !== "REY_AM_INTERMEDIATE_V1"
  ) {
    throw new Error("Data XML perantara tidak valid.");
  }

  const xmlText = intermediate.originalXML;

  if (!xmlText) {
    throw new Error("Data XML asli tidak ditemukan.");
  }

  const doc = new DOMParser().parseFromString(
    xmlText,
    "application/xml"
  );

  if (doc.querySelector("parsererror")) {
    throw new Error("XML gagal dibaca.");
  }

  const root = doc.documentElement;

  const width = number(root.getAttribute("width"), 1080);
  const height = number(root.getAttribute("height"), 1920);
  const fps = number(root.getAttribute("fps"), 30);
  const duration = number(root.getAttribute("totalTime"), 0);

  const shapes = Array.from(
    doc.getElementsByTagName("shape")
  );

  const objects = shapes.map((shape, index) => {
    const startTime = number(
      shape.getAttribute("startTime")
    );

    const endTime = number(
      shape.getAttribute("endTime")
    );

    const fillType = shape.getAttribute("fillType");
    const fillImage = shape.getAttribute("fillImage");

    const effects = getEffects(shape);

    return {
      index: index + 1,
      id: shape.getAttribute("id"),
      label: shape.getAttribute("label") || "REY PHOTO",
      fillType,
      fillImage,

      isPhotoSlot:
        fillType === "media" &&
        Boolean(fillImage),

      startTime,
      endTime: Math.max(startTime, endTime),

      transform: getTransform(shape),
      effects
    };
  });

  const photoObjects = objects.filter(
    object => object.isPhotoSlot
  );

  const audioElements = Array.from(
    doc.getElementsByTagName("audio")
  );

  const audioSources = audioElements.map(audio => ({
    id: audio.getAttribute("id"),
    name: audio.getAttribute("label") || "Audio",
    source: audio.getAttribute("src"),
    startTime: number(audio.getAttribute("startTime")),
    endTime: number(audio.getAttribute("endTime")),
    outTime: number(audio.getAttribute("outTime"))
  }));

  const allEffects = objects.flatMap(object =>
    object.effects.map(effect => effect.id)
  );

  const effectCounts = {};

  allEffects.forEach(id => {
    effectCounts[id] = (effectCounts[id] || 0) + 1;
  });

  return {
    format: "REY_CAPCUT_TRANSLATION_V3",

    project: {
      title: root.getAttribute("title") || "REY AM TO CAPCUT",
      width,
      height,
      fps,
      duration
    },

    summary: {
      totalObjects: objects.length,
      photoSlots: photoObjects.length,
      keyframes: objects.reduce(
        (sum, object) =>
          sum + object.transform.keyframes.reduce(
            (count, item) => count + item.frames.length,
            0
          ),
        0
      ),
      effects: allEffects.length,
      audioTracks: audioSources.length
    },

    objects,
    audioSources,
    effectCounts
  };
}

export { convertAMProject };
