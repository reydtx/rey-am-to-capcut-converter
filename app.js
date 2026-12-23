
import { Filesystem, Directory, Encoding } from "@capacitor/filesystem";

const fileInput = document.getElementById("xml");
const filename = document.getElementById("filename");
const analyzeButton = document.getElementById("analyze");
const downloadButton = document.getElementById("download");
const status = document.getElementById("status");
const saveStatus = document.getElementById("saveStatus");

let selectedFile = null;
let output = null;

fileInput.addEventListener("change", () => {
  selectedFile = fileInput.files && fileInput.files.length
    ? fileInput.files[0]
    : null;

  output = null;
  downloadButton.disabled = true;
  saveStatus.textContent = "";

  if (selectedFile) {
    filename.textContent =
      "File terpilih: " + selectedFile.name +
      " (" + (selectedFile.size / 1024).toFixed(1) + " KB)";

    analyzeButton.disabled = false;
    status.textContent = "File berhasil dipilih. Tekan ANALISIS XML.";
  } else {
    filename.textContent = "Belum ada file dipilih.";
    analyzeButton.disabled = true;
    status.textContent = "Menunggu file XML...";
  }
});

function serializeElement(element) {
  const result = {
    tag: element.tagName,
    attributes: {},
    text: element.children.length ? "" : element.textContent.trim(),
    children: []
  };

  Array.from(element.attributes).forEach(attr => {
    result.attributes[attr.name] = attr.value;
  });

  result.children = Array.from(element.children).map(child =>
    serializeElement(child)
  );

  return result;
}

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
      media: mediaElements.map(item => serializeElement(item)),
      keyframes: keyframes.map(item => serializeElement(item)),
      effectCounts: effectCounts,
      originalXML: xmlText
    };

    document.getElementById("objects").textContent = shapes.length;
    document.getElementById("keyframes").textContent = keyframes.length;
    document.getElementById("effects").textContent = effects.length;
    document.getElementById("media").textContent = mediaElements.length;

    downloadButton.disabled = false;
    status.textContent = "BERHASIL! Data XML sudah masuk ke aplikasi.";

  } catch (error) {
    output = null;
    status.textContent = "GAGAL MEMBACA XML: " + error.message;
  } finally {
    analyzeButton.disabled = !selectedFile;
  }
});

downloadButton.addEventListener("click", async () => {
  if (!output) {
    saveStatus.textContent = "Analisis XML terlebih dahulu.";
    return;
  }

  try {
    downloadButton.disabled = true;
    saveStatus.textContent = "Sedang menyimpan JSON...";

    const json = JSON.stringify(output, null, 2);

    const result = await Filesystem.writeFile({
      path: "REY-AM-INTERMEDIATE.json",
      data: json,
      directory: Directory.Documents,
      encoding: Encoding.UTF8,
      recursive: true
    });

    saveStatus.textContent =
      "BERHASIL! JSON tersimpan di dokumen aplikasi.\n" + result.uri;

  } catch (error) {
    saveStatus.textContent = "GAGAL MENYIMPAN: " + error.message;
  } finally {
    downloadButton.disabled = false;
  }
});
