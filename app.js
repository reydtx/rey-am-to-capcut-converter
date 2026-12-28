
import { Filesystem, Directory, Encoding } from "@capacitor/filesystem";
import { Share } from "@capacitor/share";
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

const makeId = () =>
  "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, c => {
    const r = Math.random() * 16 | 0;
    const v = c === "x" ? r : (r & 3 | 8);
    return v.toString(16).toUpperCase();
  });

function setStatus(element, message) {
  if (element) element.textContent = message;
}

function serializeElement(element) {
  return {
    tag: element.tagName,
    attributes: Object.fromEntries(
      Array.from(element.attributes).map(attr => [
        attr.name,
        attr.value
      ])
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

async function shareFile(path, data, mimeType) {
  const saved = await Filesystem.writeFile({
    path,
    data,
    directory: Directory.Cache,
    recursive: true
  });

  await Share.share({
    title: path,
    text: "File dari REY AM TO CAPCUT",
    files: [saved.uri],
    dialogTitle: "Bagikan atau simpan file"
  });
}

// Input foto pengganti
const photoInput = document.createElement("input");
photoInput.type = "file";
photoInput.accept = "image/jpeg,image/png,image/webp";
photoInput.multiple = true;
photoInput.style.display = "block";
photoInput.style.margin = "12px 0";
photoInput.style.width = "100%";

const photoLabel = document.createElement("p");
photoLabel.textContent = "Pilih foto pengganti:";

saveConvertedButton.parentNode.insertBefore(
  photoLabel,
  saveConvertedButton
);

saveConvertedButton.parentNode.insertBefore(
  photoInput,
  saveConvertedButton
);

// Pilih XML
fileInput.addEventListener("change", () => {
  selectedFile = fileInput.files?.[0] || null;
  selectedPhotos = [];
  output = null;
  convertedOutput = null;
  photoInput.value = "";

  filename.textContent = selectedFile
    ? "File terpilih: " + selectedFile.name
    : "Belum ada file dipilih.";

  setStatus(
    status,
    selectedFile ? "File XML dipilih." : "Menunggu XML..."
  );

  setStatus(saveStatus, "Menunggu proses...");
  updateButtons();
});

// Pilih foto
photoInput.addEventListener("change", () => {
  selectedPhotos = Array.from(photoInput.files || []);

  setStatus(
    saveStatus,
    selectedPhotos.length
      ? selectedPhotos.length + " foto berhasil dipilih."
      : "Belum ada foto."
  );
});

// Analisis XML
analyzeButton.addEventListener("click", async () => {
  if (!selectedFile) {
    setStatus(status, "Pilih file XML terlebih dahulu.");
    return;
  }

  try {
    analyzeButton.disabled = true;
    output = null;
    convertedOutput = null;
    updateButtons();

    setStatus(status, "Membaca XML...");

    const xmlText = await selectedFile.text();

    const doc = new DOMParser().parseFromString(
      xmlText,
      "application/xml"
    );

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
    output = null;
    convertedOutput = null;
    setStatus(status, "GAGAL ANALISIS: " + error.message);

  } finally {
    updateButtons();
  }
});

// Simpan dan bagikan JSON
downloadButton.addEventListener("click", async () => {
  if (!output) return;

  try {
    downloadButton.disabled = true;
    setStatus(saveStatus, "Membuat file JSON...");

    const json = JSON.stringify(output, null, 2);

    await shareFile(
      "REY-AM-INTERMEDIATE.json",
      json,
      "application/json"
    );

    setStatus(saveStatus, "Menu berbagi JSON berhasil dibuka.");

  } catch (error) {
    setStatus(saveStatus, "GAGAL JSON: " + error.message);

  } finally {
    updateButtons();
  }
});

// Konversi ke CapCut
convertButton.addEventListener("click", async () => {
  if (!output) {
    setStatus(status, "Analisis XML terlebih dahulu.");
    return;
  }

  try {
    convertButton.disabled = true;
    convertedOutput = null;

    setStatus(status, "Sedang mengonversi XML...");

    const translated = convertAMProject(output);

    if (!translated || !translated.summary) {
      throw new Error("Hasil penerjemahan XML tidak valid.");
    }

    if (!translated.summary.photoSlots) {
      throw new Error("Tidak ditemukan slot foto pengganti.");
    }

    const draft = buildCapCutDraft(translated);

    if (!draft || !draft.materials) {
      throw new Error("Struktur draft CapCut gagal dibuat.");
    }

    convertedOutput = draft;

    setStatus(
      status,
      "Konversi berhasil! " +
      translated.summary.totalObjects +
      " objek dan " +
      translated.summary.photoSlots +
      " slot foto."
    );

    setStatus(saveStatus, "Pilih foto pengganti lalu simpan paket.");

  } catch (error) {
    convertedOutput = null;
    setStatus(status, "GAGAL KONVERSI: " + error.message);

  } finally {
    updateButtons();
  }
});

// Buat dan bagikan paket ZIP
saveConvertedButton.addEventListener("click", async () => {
  if (!convertedOutput) return;

  const photos = selectedPhotos.filter(photo =>
    /\.(jpg|jpeg|png|webp)$/i.test(photo.name)
  );

  if (!photos.length) {
    setStatus(saveStatus, "Pilih minimal satu foto JPG, PNG, atau WEBP.");
    return;
  }

  try {
    saveConvertedButton.disabled = true;
    setStatus(saveStatus, "Membuat paket ZIP...");

    const zip = new JSZip();
    const mediaFolder = zip.folder("REY_MEDIA");

    const materials = convertedOutput.materials.videos || [];

    if (!materials.length) {
      throw new Error("Material foto tidak ditemukan.");
    }

    const metadataItems = [];

    for (let i = 0; i < materials.length; i++) {
      const photo = photos[i % photos.length];
      const extension = photo.name.split(".").pop().toLowerCase();
      const safeName = "REY_PHOTO_" + (i + 1) + "." + extension;
      const relativePath = "REY_MEDIA/" + safeName;
      const material = materials[i];

      mediaFolder.file(safeName, await photo.arrayBuffer());

      material.material_name = safeName;
      material.path = relativePath;
      material.type = "photo";
      material.duration = Math.max(
        Number(material.duration) || 0,
        Number(convertedOutput.duration) || 0
      );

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
      "draft_meta_info.json = project metadata\n" +
      "REY_MEDIA = replacement photos\n\n" +
      "Experimental package. CapCut Android compatibility has not been verified."
    );

    const base64 = await zip.generateAsync({
      type: "base64",
      compression: "DEFLATE",
      compressionOptions: { level: 6 }
    });

    setStatus(saveStatus, "Menyimpan ZIP ke penyimpanan sementara...");

    const saved = await Filesystem.writeFile({
      path: "REY-CAPCUT-PACKAGE.zip",
      data: base64,
      directory: Directory.Cache,
      recursive: true
    });

    setStatus(saveStatus, "Membuka menu berbagi Android...");

    await Share.share({
      title: "REY CAPCUT PACKAGE",
      text: "Paket hasil konversi Alight Motion",
      files: [saved.uri],
      dialogTitle: "Simpan paket CapCut"
    });

    setStatus(saveStatus, "Paket ZIP siap dibagikan atau disimpan.");

  } catch (error) {
    setStatus(
      saveStatus,
      "GAGAL MENYIMPAN: " + error.message
    );

  } finally {
    updateButtons();
  }
});

updateButtons();
