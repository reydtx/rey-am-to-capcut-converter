
import { Filesystem, Directory, Encoding } from "@capacitor/filesystem";
import { convertAMProject } from "./converter.js";
import { buildCapCutDraft } from "./capcut-draft.js";

const $ = (id) => document.getElementById(id);

const fileInput = $("xml");
const filename = $("filename");
const analyzeButton = $("analyze");
const downloadButton = $("download");
const convertButton = $("convert");
const saveConvertedButton = $("saveConverted");
const status = $("status");
const saveStatus = $("saveStatus");

let selectedFile = null;
let output = null;
let convertedOutput = null;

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
    text: element.children.length
      ? ""
      : element.textContent.trim(),
    children: Array.from(element.children).map(serializeElement)
  };
}

function updateButtons() {
  analyzeButton.disabled = !selectedFile;
  downloadButton.disabled = !output;
  convertButton.disabled = !output;
  saveConvertedButton.disabled = !convertedOutput;
}

function saveJSON(data, path) {
  return Filesystem.writeFile({
    path,
    data: JSON.stringify(data, null, 2),
    directory: Directory.Documents,
    encoding: Encoding.UTF8,
    recursive: true
  });
}

fileInput.addEventListener("change", () => {
  selectedFile = fileInput.files?.[0] || null;

  output = null;
  convertedOutput = null;

  if (selectedFile) {
    filename.textContent =
      "File terpilih: " +
      selectedFile.name +
      " (" +
      (selectedFile.size / 1024).toFixed(1) +
      " KB)";

    setStatus(status, "File berhasil dipilih. Tekan ANALISIS XML.");
  } else {
    filename.textContent = "Belum ada file dipilih.";
    setStatus(status, "Menunggu file XML...");
  }

  setStatus(saveStatus, "Menunggu proses konversi...");
  updateButtons();
});

analyzeButton.addEventListener("click", async () => {
  if (!selectedFile) return;

  try {
    analyzeButton.disabled = true;
    output = null;
    convertedOutput = null;
    updateButtons();

    setStatus(status, "Sedang membaca XML...");

    const xmlText = await selectedFile.text();

    const doc = new DOMParser().parseFromString(
      xmlText,
      "application/xml"
    );

    if (doc.querySelector("parsererror")) {
      throw new Error("Format XML tidak valid atau rusak.");
    }

    const root = doc.documentElement;
    const shapes = Array.from(doc.getElementsByTagName("shape"));
    const keyframes = Array.from(doc.getElementsByTagName("kf"));
    const effects = Array.from(doc.getElementsByTagName("effect"));
    const mediaElements = Array.from(doc.getElementsByTagName("media"));

    const effectCounts = {};

    effects.forEach(effect => {
      const name =
        effect.getAttribute("name") ||
        effect.getAttribute("type") ||
        effect.getAttribute("id") ||
        "Tidak diketahui";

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
        media: mediaElements.length
      },

      objects: shapes.map((shape, index) => ({
        index: index + 1,
        data: serializeElement(shape)
      })),

      media: mediaElements.map(serializeElement),
      keyframes: keyframes.map(serializeElement),
      effectCounts,
      originalXML: xmlText
    };

    $("objects").textContent = shapes.length;
    $("keyframes").textContent = keyframes.length;
    $("effects").textContent = effects.length;
    $("media").textContent = mediaElements.length;

    setStatus(status, "BERHASIL! XML berhasil dianalisis.");
    setStatus(saveStatus, "Data siap dikonversi.");

  } catch (error) {
    output = null;
    convertedOutput = null;

    setStatus(status, "GAGAL: " + error.message);

  } finally {
    updateButtons();
  }
});

downloadButton.addEventListener("click", async () => {
  if (!output) return;

  try {
    downloadButton.disabled = true;
    setStatus(saveStatus, "Sedang menyimpan data JSON...");

    await saveJSON(output, "REY-AM-INTERMEDIATE.json");

    setStatus(
      saveStatus,
      "BERHASIL! REY-AM-INTERMEDIATE.json tersimpan."
    );

  } catch (error) {
    setStatus(saveStatus, "GAGAL MENYIMPAN: " + error.message);
  } finally {
    updateButtons();
  }
});

convertButton.addEventListener("click", () => {
  if (!output) return;

  try {
    convertButton.disabled = true;
    setStatus(status, "Sedang menerjemahkan struktur proyek...");

    convertedOutput = convertAMProject(output);

    const summary = convertedOutput.summary;

    setStatus(
      saveStatus,
      "PENERJEMAHAN SELESAI\n" +
      "Objek: " + summary.totalObjects +
      "\nKeyframe: " + summary.totalKeyframes +
      "\nEfek terpetakan: " + summary.supportedEffects +
      "\nEfek belum terpetakan: " + summary.unsupportedEffects
    );

    setStatus(
      status,
      "Struktur berhasil diterjemahkan. Belum menjadi draft CapCut."
    );

  } catch (error) {
    convertedOutput = null;
    setStatus(status, "GAGAL KONVERSI: " + error.message);

  } finally {
    updateButtons();
  }
});

saveConvertedButton.addEventListener("click", async () => {
  if (!convertedOutput) return;

  try {
    saveConvertedButton.disabled = true;
    setStatus(saveStatus, "Sedang menyimpan hasil konversi...");

    await saveJSON(
      convertedOutput,
      "REY-CAPCUT-TRANSLATION.json"
    );

    setStatus(
      saveStatus,
      "BERHASIL! REY-CAPCUT-TRANSLATION.json tersimpan."
    );

  } catch (error) {
    setStatus(saveStatus, "GAGAL MENYIMPAN: " + error.message);
  } finally {
    updateButtons();
  }
});

updateButtons();
