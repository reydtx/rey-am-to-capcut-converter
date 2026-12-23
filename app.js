
import { Filesystem, Directory, Encoding } from "@capacitor/filesystem";
import { convertAMProject } from "./converter.js";
import { buildCapCutDraft } from "./capcut-draft.js";
import JSZip from "jszip";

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
photoLabel.style.marginTop = "15px";

saveConvertedButton.parentNode.insertBefore(
  photoLabel,
  saveConvertedButton
);
saveConvertedButton.parentNode.insertBefore(
  photoInput,
  saveConvertedButton
);

photoInput.addEventListener("change", () => {
  selectedPhotos = Array.from(photoInput.files || []);

  setStatus(
    saveStatus,
    selectedPhotos.length
      ? selectedPhotos.length + " foto berhasil dipilih."
      : "Belum ada foto dipilih."
  );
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

async function saveJSON(data, path) {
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
  selectedPhotos = [];
  photoInput.value = "";

  filename.textContent = selectedFile
    ? "File terpilih: " + selectedFile.name
    : "Belum ada file dipilih.";

  setStatus(
    status,
    selectedFile ? "File XML berhasil dipilih." : "Menunggu file XML..."
  );

  setStatus(saveStatus, "Menunggu proses...");
  updateButtons();
});

analyzeButton.addEventListener("click", async () => {
  if (!selectedFile) return;

  try {
    analyzeButton.disabled = true;
    output = null;
    convertedOutput = null;

    setStatus(status, "Sedang membaca XML...");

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
    setStatus(saveStatus, "XML siap dikonversi.");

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
    setStatus(saveStatus, "Data XML berhasil disimpan.");
  } catch (error) {
    setStatus(saveStatus, "Gagal menyimpan: " + error.message);
  }
});

convertButton.addEventListener("click", () => {
  if (!output) return;

  try {
    convertButton.disabled = true;
    convertedOutput = null;

    setStatus(status, "Menerjemahkan XML...");

    const translated = convertAMProject(output);
    convertedOutput = buildCapCutDraft(translated);

    setStatus(status, "Struktur draft berhasil dibuat.");
    setStatus(saveStatus, "Pilih foto, lalu tekan SIMPAN HASIL KONVERSI.");

  } catch (error) {
    convertedOutput = null;
    setStatus(status, "GAGAL KONVERSI: " + error.message);
  } finally {
    updateButtons();
  }
});

saveConvertedButton.addEventListener("click", async () => {
  if (!convertedOutput) return;

  if (!selectedPhotos.length) {
    setStatus(saveStatus, "Pilih minimal satu foto terlebih dahulu.");
    return;
  }

  try {
    saveConvertedButton.disabled = true;
    setStatus(saveStatus, "Sedang membuat paket proyek...");

    const zip = new JSZip();
    const mediaFolder = zip.folder("REY_MEDIA");

    const materials = convertedOutput.materials.videos;

    for (let i = 0; i < materials.length; i++) {
      const photo = selectedPhotos[i % selectedPhotos.length];

      const extension = photo.name.includes(".")
        ? photo.name.split(".").pop().toLowerCase()
        : "jpg";

      const safeName = "REY_PHOTO_" + (i + 1) + "." + extension;
      const mediaPath = "REY_MEDIA/" + safeName;

      mediaFolder.file(safeName, await photo.arrayBuffer());

      materials[i].material_name = safeName;
      materials[i].path = mediaPath;
      materials[i].type = "photo";
    }

    zip.file(
      "draft_content.json",
      JSON.stringify(convertedOutput, null, 2)
    );

    zip.file(
      "README.txt",
      "REY AM TO CAPCUT\n\n" +
      "draft_content.json: struktur draft hasil konversi.\n" +
      "REY_MEDIA: foto pengganti.\n\n" +
      "Paket ini masih perlu diuji kompatibilitasnya dengan CapCut Android."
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

    setStatus(
      saveStatus,
      "BERHASIL! REY-CAPCUT-PACKAGE.zip tersimpan di Documents."
    );

  } catch (error) {
    setStatus(saveStatus, "GAGAL MEMBUAT ZIP: " + error.message);
  } finally {
    updateButtons();
  }
});

updateButtons();
