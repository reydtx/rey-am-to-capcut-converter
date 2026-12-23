
import { Filesystem, Directory, Encoding } from "@capacitor/filesystem";
import { convertAMProject } from "./converter.js";

const fileInput = document.getElementById("xml");
const filename = document.getElementById("filename");
const analyzeButton = document.getElementById("analyze");
const downloadButton = document.getElementById("download");
const status = document.getElementById("status");
const saveStatus = document.getElementById("saveStatus");

let selectedFile = null;
let output = null;
let convertedOutput = null;

function setText(id, value) {
  const element = document.getElementById(id);
  if (element) element.textContent = value;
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

function resetOutput() {
  output = null;
  convertedOutput = null;
  downloadButton.disabled = true;
  setText("saveStatus", "");
}

fileInput.addEventListener("change", () => {
  selectedFile = fileInput.files?.[0] || null;
  resetOutput();

  if (selectedFile) {
    filename.textContent =
      "File terpilih: " +
      selectedFile.name +
      " (" +
      (selectedFile.size / 1024).toFixed(1) +
      " KB)";

    analyzeButton.disabled = false;
    status.textContent = "File berhasil dipilih. Tekan ANALISIS XML.";
  } else {
    filename.textContent = "Belum ada file dipilih.";
    analyzeButton.disabled = true;
    status.textContent = "Menunggu file XML...";
  }
});

analyzeButton.addEventListener("click", async () => {
  if (!selectedFile) {
    status.textContent = "Pilih XML terlebih dahulu.";
    return;
  }

  try {
    analyzeButton.disabled = true;
    downloadButton.disabled = true;
    status.textContent = "Sedang membaca XML...";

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

    setText("objects", shapes.length);
    setText("keyframes", keyframes.length);
    setText("effects", effects.length);
    setText("media", mediaElements.length);

    downloadButton.disabled = false;
    status.textContent =
      "BERHASIL! Data XML sudah masuk ke aplikasi.";

  } catch (error) {
    output = null;
    status.textContent =
      "GAGAL MEMBACA XML: " + error.message;
  } finally {
    analyzeButton.disabled = !selectedFile;
  }
});

async function saveJSON(data, path) {
  return Filesystem.writeFile({
    path,
    data: JSON.stringify(data, null, 2),
    directory: Directory.Documents,
    encoding: Encoding.UTF8,
    recursive: true
  });
}

downloadButton.addEventListener("click", async () => {
  if (!output) {
    saveStatus.textContent = "Analisis XML terlebih dahulu.";
    return;
  }

  try {
    downloadButton.disabled = true;
    saveStatus.textContent = "Sedang menyimpan JSON...";

    await saveJSON(output, "REY-AM-INTERMEDIATE.json");

    saveStatus.textContent =
      "BERHASIL! Data JSON tersimpan di dokumen aplikasi.";

  } catch (error) {
    saveStatus.textContent =
      "GAGAL MENYIMPAN: " + error.message;
  } finally {
    downloadButton.disabled = false;
  }
});

// Mesin penerjemah AM ke data perantara CapCut
window.convertAM = async function () {
  if (!output) {
    status.textContent = "Masukkan dan analisis XML terlebih dahulu.";
    return;
  }

  try {
    status.textContent = "Sedang menerjemahkan proyek...";

    convertedOutput = convertAMProject(output);

    setText(
      "saveStatus",
      "Penerjemahan selesai.\n" +
      "Objek: " + convertedOutput.summary.totalObjects +
      "\nKeyframe: " + convertedOutput.summary.totalKeyframes +
      "\nEfek terpetakan: " + convertedOutput.summary.supportedEffects +
      "\nEfek belum terpetakan: " + convertedOutput.summary.unsupportedEffects
    );

    status.textContent =
      "Penerjemahan struktur selesai. Belum menjadi draft CapCut.";

  } catch (error) {
    convertedOutput = null;
    status.textContent =
      "GAGAL MENERJEMAHKAN: " + error.message;
  }
};

// Simpan hasil penerjemahan
window.saveConvertedJSON = async function () {
  if (!convertedOutput) {
    status.textContent = "Jalankan penerjemahan terlebih dahulu.";
    return;
  }

  try {
    await saveJSON(
      convertedOutput,
      "REY-CAPCUT-TRANSLATION.json"
    );

    setText(
      "saveStatus",
      "Hasil penerjemahan berhasil disimpan."
    );

  } catch (error) {
    setText(
      "saveStatus",
      "Gagal menyimpan: " + error.message
    );
  }
};
