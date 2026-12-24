
import { Filesystem, Directory, Encoding } from "@capacitor/filesystem";
import { convertAMProject } from "./converter.js";
import { buildCapCutDraft } from "./capcut-draft.js";
import JSZip from "jszip";

const $ = id => document.getElementById(id);
const fileInput = $("xml");
const filename = $("filename");
const analyzeButton = $("analyze");
const downloadButton = $("download");
const convertButton = $("convert");
const saveConvertedButton = $("saveConverted");
const status = $("status");
const saveStatus = $("saveStatus");

let selectedFile = null;
let selectedPhotos = [];
let output = null;
let convertedOutput = null;

const photoInput = document.createElement("input");
photoInput.type = "file";
photoInput.accept = "image/*";
photoInput.multiple = true;
photoInput.style.display = "block";
photoInput.style.margin = "12px 0";

const photoLabel = document.createElement("p");
photoLabel.textContent = "Pilih foto pengganti:";
saveConvertedButton.parentNode.insertBefore(photoLabel, saveConvertedButton);
saveConvertedButton.parentNode.insertBefore(photoInput, saveConvertedButton);

function setStatus(element, message) {
  if (element) element.textContent = message;
}

function serializeElement(element) {
  return {
    tag: element.tagName,
    attributes: Object.fromEntries(
      Array.from(element.attributes).map(attr => [attr.name, attr.value])
    ),
    text: element.children.length ? "" : element.textContent.trim(),
    children: Array.from(element.children).map(serializeElement)
  };
}

function updateButtons() {
  analyzeButton.disabled = !selectedFile;
  downloadButton.disabled = !output;
  convertButton.disabled = !output;
  saveConvertedButton.disabled = !convertedOutput;
}

async function saveJSON(data, path) {
  return Filesystem.writeFile({
    path,
    data: JSON.stringify(data, null, 2),
    directory: Directory.Documents,
    encoding: Encoding.UTF8,
    recursive: true
  });
}

function makeId() {
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, c => {
    const r = Math.random() * 16 | 0;
    return (c === "x" ? r : (r & 3 | 8)).toString(16).toUpperCase();
  });
}

fileInput.addEventListener("change", () => {
  selectedFile = fileInput.files?.[0] || null;
  selectedPhotos = [];
  output = null;
  convertedOutput = null;
  photoInput.value = "";

  filename.textContent = selectedFile
    ? "File terpilih: " + selectedFile.name
    : "Belum ada file dipilih.";

  setStatus(status, selectedFile ? "File XML dipilih." : "Menunggu XML...");
  setStatus(saveStatus, "Menunggu proses...");
  updateButtons();
});

photoInput.addEventListener("change", () => {
  selectedPhotos = Array.from(photoInput.files || []);
  setStatus(
    saveStatus,
    selectedPhotos.length
      ? selectedPhotos.length + " foto dipilih."
      : "Belum ada foto."
  );
});

analyzeButton.addEventListener("click", async () => {
  if (!selectedFile) return;

  try {
    analyzeButton.disabled = true;
    output = null;
    convertedOutput = null;
    setStatus(status, "Membaca XML...");

    const xmlText = await selectedFile.text();
    const doc = new DOMParser().parseFromString(xmlText, "application/xml");

    if (doc.querySelector("parsererror")) {
      throw new Error("Format XML tidak valid.");
    }

    const root = doc.documentElement;
    const shapes = Array.from(doc.getElementsByTagName("shape"));
    const keyframes = Array.from(doc.getElementsByTagName("kf"));
    const effects = Array.from(doc.getElementsByTagName("effect"));
    const media = Array.from(doc.getElementsByTagName("media"));

    const effectCounts = {};
    effects.forEach(effect => {
      const name = effect.getAttribute("id") || "unknown";
      effectCounts[name] = (effectCounts[name] || 0) + 1;
    });

    output = {
      format: "REY_AM_INTERMEDIATE_V1",
      fileName: selectedFile.name,
      project: {
        title: root.getAttribute("title"),
        width: root.getAttribute("width"),
        height: root.getAttribute("height"),
        fps: root.getAttribute("fps"),
        totalTime: root.getAttribute("totalTime"),
        background: root.getAttribute("bgcolor"),
        alightMotionVersion: root.getAttribute("am")
      },
      summary: {
        objects: shapes.length,
        keyframes: keyframes.length,
        effects: effects.length,
        media: media.length
      },
      objects: shapes.map((shape, index) => ({
        index: index + 1,
        data: serializeElement(shape)
      })),
      media: media.map(serializeElement),
      keyframes: keyframes.map(serializeElement),
      effectCounts,
      originalXML: xmlText
    };

    $("objects").textContent = shapes.length;
    $("keyframes").textContent = keyframes.length;
    $("effects").textContent = effects.length;
    $("media").textContent = media.length;

    setStatus(status, "XML berhasil dianalisis.");
    setStatus(saveStatus, "Siap dikonversi.");
  } catch (error) {
    setStatus(status, "GAGAL: " + error.message);
  } finally {
    updateButtons();
  }
});

downloadButton.addEventListener("click", async () => {
  if (!output) return;
  try {
    await saveJSON(output, "REY-AM-INTERMEDIATE.json");
    setStatus(saveStatus, "Data perantara berhasil disimpan.");
  } catch (error) {
    setStatus(saveStatus, "Gagal: " + error.message);
  }
});

convertButton.addEventListener("click", () => {
  if (!output) {
    setStatus(status, "ERROR: Data XML belum dianalisis.");
    return;
  }

  try {
    convertButton.disabled = true;
    convertedOutput = null;

    setStatus(status, "Memeriksa data XML...");

    if (output.format !== "REY_AM_INTERMEDIATE_V1") {
      throw new Error("Format XML perantara tidak cocok.");
    }

    if (!Array.isArray(output.objects) || output.objects.length === 0) {
      throw new Error("Tidak ditemukan objek shape dalam XML.");
    }

    setStatus(status, "Menerjemahkan " + output.objects.length + " objek...");

    const translated = convertAMProject(output);

    if (!translated.objects || translated.objects.length === 0) {
      throw new Error("Hasil terjemahan tidak memiliki objek.");
    }


    const translated = convertAMProject(output);

if (translated.summary.photoSlots === 0) {
  throw new Error("Tidak ditemukan slot foto pengganti.");
}

convertedOutput = buildCapCutDraft(translated);

setStatus(
  status,
  "Berhasil membaca " +
  translated.summary.totalObjects +
  " objek dan " +
  translated.summary.photoSlots +
  " slot foto."
);

    if (!convertedOutput.tracks?.length) {
      throw new Error("Track CapCut gagal dibuat.");
    }

    setStatus(
      status,
      "KONVERSI BERHASIL: " +
      translated.objects.length +
      " objek, " +
      translated.summary.totalEffects +
      " efek."
    );

    setStatus(saveStatus, "Silakan pilih foto pengganti.");

  } catch (error) {
    console.error("REY CONVERTER ERROR:", error);

    setStatus(
      status,
      "GAGAL KONVERSI: " +
      (error.stack || error.message || String(error))
    );

    setStatus(saveStatus, "Konversi belum berhasil.");
  } finally {
    updateButtons();
  }
});
  if (!output) return;
  try {
    convertButton.disabled = true;
    convertedOutput = null;
    setStatus(status, "Menerjemahkan XML...");

    const translated = convertAMProject(output);
    convertedOutput = buildCapCutDraft(translated);

    setStatus(status, "Struktur draft berhasil dibuat.");
    setStatus(saveStatus, "Pilih foto lalu simpan paket.");
  } catch (error) {
    setStatus(status, "GAGAL KONVERSI: " + error.message);
  } finally {
    updateButtons();
  }
});

saveConvertedButton.addEventListener("click", async () => {
  if (!convertedOutput) return;

  if (!selectedPhotos.length) {
    setStatus(saveStatus, "Pilih minimal satu foto.");
    return;
  }

  try {
    saveConvertedButton.disabled = true;
    setStatus(saveStatus, "Membuat paket proyek...");

    const zip = new JSZip();
    const mediaFolder = zip.folder("REY_MEDIA");
    const materials = convertedOutput.materials.videos;
    const metadataItems = [];

    for (let i = 0; i < materials.length; i++) {
      const photo = selectedPhotos[i % selectedPhotos.length];
      const extension = photo.name.includes(".")
        ? photo.name.split(".").pop().toLowerCase()
        : "jpg";

      const safeName = "REY_PHOTO_" + (i + 1) + "." + extension;
      const relativePath = "REY_MEDIA/" + safeName;
      const material = materials[i];

      mediaFolder.file(safeName, await photo.arrayBuffer());

      material.material_name = safeName;
      material.path = relativePath;
      material.type = "photo";
      material.duration = 10800000000;

      metadataItems.push({
        ai_group_type: "",
        create_time: -1,
        duration: 0,
        enter_from: 0,
        extra_info: safeName,
        file_Path: relativePath,
        height: material.height || 1920,
        id: material.id,
        import_time: -1,
        import_time_ms: -1,
        item_source: 1,
        material_color_tag: "",
        md5: "",
        metetype: "photo",
        roughcut_time_range: {
          duration: -1,
          start: -1
        },
        sub_time_range: {
          duration: -1,
          start: -1
        },
        type: 0,
        width: material.width || 1080
      });
    }

    const now = Math.floor(Date.now() / 1000);
    const projectId = makeId();

    const metaInfo = {
      draft_id: projectId,
      draft_name: convertedOutput.name || "REY AM TO CAPCUT",
      draft_fold_path: "",
      draft_root_path: "",
      tm_duration: convertedOutput.duration || 0,
      tm_draft_create: now,
      tm_draft_modified: now,
      draft_materials: [
        { type: 0, value: metadataItems },
        { type: 1, value: [] },
        { type: 2, value: [] },
        { type: 3, value: [] },
        { type: 6, value: [] },
        { type: 7, value: [] },
        { type: 8, value: [] }
      ]
    };

    zip.file(
      "draft_content.json",
      JSON.stringify(convertedOutput, null, 2)
    );

    zip.file(
      "draft_meta_info.json",
      JSON.stringify(metaInfo, null, 2)
    );

    zip.file(
      "README.txt",
      "REY AM TO CAPCUT\n\n" +
      "draft_content.json = timeline project\n" +
      "draft_meta_info.json = project metadata and media list\n" +
      "REY_MEDIA = replacement photos\n\n" +
      "This package is experimental and not yet verified on CapCut Android 20.5.0."
    );

    const base64 = await zip.generateAsync({
      type: "base64",
      compression: "DEFLATE",
      compressionOptions: { level: 6 }
    });

    await Filesystem.writeFile({
      path: "REY-CAPCUT-PACKAGE.zip",
      data: base64,
      directory: Directory.Documents,
      recursive: true
    });

    setStatus(saveStatus, "Paket baru berhasil disimpan di Documents.");
  } catch (error) {
    setStatus(saveStatus, "GAGAL: " + error.message);
  } finally {
    updateButtons();
  }
});

updateButtons();
