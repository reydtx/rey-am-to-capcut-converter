
const number = (value, fallback = 0) => {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
};

const parseVector = (value, fallback = [0]) => {
  if (value === null || value === undefined || value === "") {
    return [...fallback];
  }

  return String(value)
    .split(",")
    .map(v => number(v.trim()));
};

function getChild(element, tag) {
  return Array.from(element.children).find(
    child => child.tagName === tag
  ) || null;
}

// Waktu keyframe XML Alight Motion menggunakan detik.
// Diubah menjadi milidetik agar sesuai sistem proyek.
function getKeyframes(element) {
  if (!element) return [];

  return Array.from(element.children)
    .filter(child => child.tagName === "kf")
    .map(kf => ({
      time: number(kf.getAttribute("t")) * 1000,
      value: parseVector(kf.getAttribute("v")),
      easing: kf.getAttribute("e") || ""
    }));
}

function getStaticValue(element, fallback) {
  if (!element) return [...fallback];

  return parseVector(
    element.getAttribute("value"),
    fallback
  );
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

  const position = getStaticValue(location, [540, 960, 0]);
  const scaleValue = getStaticValue(scale, [1, 1, 1]);
  const rotationValue = getStaticValue(rotation, [0]);
  const opacityValue = getStaticValue(opacity, [1]);

  const keyframes = [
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
  ].filter(item => item.frames.length > 0);

  return {
    position,
    scale: scaleValue,
    rotation: rotationValue[0] ?? 0,
    opacity: opacityValue[0] ?? 1,
    keyframes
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
          name: property.getAttribute("name") || "",
          type: property.getAttribute("type") || "",
          value: property.getAttribute("value") || "",
          keyframes: getKeyframes(property)
        }))
    }));
}

function getMedia(doc) {
  return Array.from(doc.getElementsByTagName("media"))
    .map((media, index) => ({
      index: index + 1,
      id: media.getAttribute("id") || "",
      name: media.getAttribute("label") ||
            media.getAttribute("name") || "",
      uri: media.getAttribute("uri") || "",
      type: media.getAttribute("type") || "",
      duration: number(media.getAttribute("duration")),
      width: number(media.getAttribute("width")),
      height: number(media.getAttribute("height")),
      size: number(media.getAttribute("size"))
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
      id: shape.getAttribute("id") || "",
      label: shape.getAttribute("label") || "REY PHOTO",
      fillType,
      fillImage,
      isPhotoSlot:
        fillType === "media" && Boolean(fillImage),
      startTime,
      endTime: Math.max(startTime, endTime),
      transform: getTransform(shape),
      effects
    };
  });

  const photoObjects = objects.filter(
    object => object.isPhotoSlot
  );

  const media = getMedia(doc);

  const audioSources = media.filter(
    item => item.type.toLowerCase().startsWith("audio/")
  );

  const effectCounts = {};
  let totalEffectKeyframes = 0;

  objects.forEach(object => {
    object.effects.forEach(effect => {
      effectCounts[effect.id] =
        (effectCounts[effect.id] || 0) + 1;

      effect.properties.forEach(property => {
        totalEffectKeyframes += property.keyframes.length;
      });
    });
  });

  const transformKeyframes = objects.reduce(
    (total, object) =>
      total +
      object.transform.keyframes.reduce(
        (count, item) => count + item.frames.length,
        0
      ),
    0
  );

  return {
    format: "REY_CAPCUT_TRANSLATION_V3",

    project: {
      title:
        root.getAttribute("title") || "REY AM TO CAPCUT",
      width,
      height,
      fps,
      duration,
      background:
        root.getAttribute("bgcolor") || "#ff000000"
    },

    summary: {
      totalObjects: objects.length,
      photoSlots: photoObjects.length,
      keyframes:
        transformKeyframes + totalEffectKeyframes,
      transformKeyframes,
      effectKeyframes: totalEffectKeyframes,
      effects: Object.values(effectCounts).reduce(
        (a, b) => a + b,
        0
      ),
      audioTracks: audioSources.length
    },

    objects,
    media,
    audioSources,
    effectCounts
  };
}

export { convertAMProject };
