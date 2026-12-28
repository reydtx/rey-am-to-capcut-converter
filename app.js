
import { Filesystem, Directory } from "@capacitor/filesystem";
import { Share } from "@capacitor/share";
import JSZip from "jszip";

import { convertAMProject } from "./converter.js";
import { buildCapCutDraft } from "./capcut-draft.js";

document.body.innerHTML = `
<style>
*{box-sizing:border-box}
body{
  margin:0;background:#090909;color:#fff;
  font-family:Arial,sans-serif;padding:20px
}
#rey-app{max-width:520px;margin:auto}
h1{font-size:25px;margin-bottom:5px}
.sub{color:#aaa;font-size:13px;margin-bottom:24px}
.panel{
  background:#171717;border:1px solid #303030;
  padding:16px;border-radius:14px;margin-bottom:14px
}
label{display:block;font-weight:bold;margin-bottom:10px}
input[type=file]{
  width:100%;background:#252525;color:#ddd;
  padding:12px;border-radius:9px
}
button{
  width:100%;padding:15px;border:0;border-radius:10px;
  background:#fff;color:#111;font-weight:bold;
  font-size:15px;margin-top:12px
}
button:disabled{opacity:.4}
#status{
  background:#171717;border-radius:10px;
  padding:14px;margin-top:15px;
  white-space:pre-wrap;font-size:13px;color:#ddd
}
.small{font-size:12px;color:#999;margin-top:9px}
</style>

<div id="rey-app">
  <h1>REY AM TO CAPCUT</h1>
  <div class="sub">Alight Motion XML → CapCut Project</div>

  <div class="panel">
    <label>1. Pilih XML Alight Motion</label>
    <input id="xmlFile" type="file" accept=".xml,text/xml">
    <div class="small">Masukkan file proyek XML asli.</div>
  </div>

  <div class="panel">
    <label>2. Pilih Foto Pengganti</label>
    <input id="photoFiles" type="file"
      accept="image/jpeg,image/png,image/webp" multiple>
    <div class="small">Foto akan digunakan bergantian jika jumlahnya kurang.</div>
  </div>

  <div class="panel">
    <label>3. Pilih Audio MP3</label>
    <input id="audioFile" type="file" accept=".mp3,audio/mpeg">
    <div class="small">Pilih MP3 jika ingin memasukkan audio.</div>
  </div>

  <div class="panel">
    <button id="convertButton">KONVERSI PROYEK</button>
    <button id="saveButton" disabled>BUAT PAKET CAPCUT</button>
  </div>

  <div id="status">Menunggu file XML...</div>
</div>
`;

const $ = id => document.getElementById(id);

let translated = null;
let converted = null;

function status(message) {
  $("status").textContent = message;
}

function getExtension(filename) {
  const match = filename.match(/\.([a-z0-9]+)$/i);
  return match ? match[1].toLowerCase() : "jpg";
}

$("convertButton").addEventListener("click", async () => {
  try {
    const xmlFile = $("xmlFile").files[0];

    if (!xmlFile) {
      throw new Error("Pilih file XML terlebih dahulu.");
    }

    status("Membaca XML Alight Motion...");

    const originalXML = await xmlFile.text();

    translated = convertAMProject({
      format: "REY_AM_INTERMEDIATE_V1",
      filename: xmlFile.name,
      originalXML
    });

    if (!translated.summary.photoSlots) {
      throw new Error("Tidak ditemukan slot foto.");
    }

    const audioFile = $("audioFile").files[0];

    converted = buildCapCutDraft(
      translated,
      Boolean(audioFile && translated.audioSources.length > 0)
    );

    $("saveButton").disabled = false;

    status(
      "ANALISIS BERHASIL\n\n" +
      "Proyek: " + translated.project.title + "\n" +
      "Resolusi: " + translated.project.width + " x " +
      translated.project.height + "\n" +
      "FPS: " + translated.project.fps + "\n" +
      "Objek: " + translated.summary.totalObjects + "\n" +
      "Slot foto: " + translated.summary.photoSlots + "\n" +
      "Keyframe: " + translated.summary.keyframes + "\n" +
      "Efek: " + translated.summary.effects + "\n" +
      "Sumber audio: " + translated.audioSources.length
    );

  } catch (error) {
    converted = null;
    $("saveButton").disabled = true;
    status("GAGAL:\n" + error.message);
  }
});

$("saveButton").addEventListener("click", async () => {
  try {
    if (!translated || !converted) {
      throw new Error("Konversi belum dilakukan.");
    }

    const photos = Array.from($("photoFiles").files || []);

    if (!photos.length) {
      throw new Error("Pilih minimal satu foto.");
    }

    const audioFile = $("audioFile").files[0];

    if (
      translated.audioSources.length > 0 &&
      !audioFile &&
      !confirm("Lanjut tanpa audio?")
    ) {
      return;
    }

    status("Menyusun paket proyek...");

    const zip = new JSZip();
    const draft = converted.draft;

    // PERBAIKAN: FOTO DIBACA DARI MATERIAL VIDEOS
    const photoMaterials = draft.materials.videos || [];

    if (!photoMaterials.length) {
      throw new Error("Material foto tidak ditemukan dalam draft.");
    }

    for (let i = 0; i < photoMaterials.length; i++) {
      const photo = photos[i % photos.length];
      const extension = getExtension(photo.name);

      const filename =
        "REY_MEDIA/REY_PHOTO_" +
        String(i + 1).padStart(2, "0") +
        "." + extension;

      photoMaterials[i].path = filename;
      zip.file(filename, photo);
    }

    let audioIncluded = false;

    if (audioFile && converted.audioMaterialId) {
      const audioPath = "REY_MEDIA/REY_AUDIO_1.mp3";

      const audioMaterial = draft.materials.audios.find(
        item => item.id === converted.audioMaterialId
      );

      if (audioMaterial) {
        audioMaterial.path = audioPath;
        zip.file(audioPath, audioFile);
        audioIncluded = true;
      }
    }

    zip.file(
      "draft_content.json",
      JSON.stringify(draft, null, 2)
    );

    const metaInfo = {
      draft_id: draft.id,
      draft_name: draft.name,
      draft_content: draft,
      draft_materials: draft.materials,
      create_time: draft.create_time,
      update_time: draft.update_time
    };

    zip.file(
      "draft_meta_info.json",
      JSON.stringify(metaInfo, null, 2)
    );

    zip.file(
      "REY_CONVERSION_REPORT.json",
      JSON.stringify({
        project: translated.project,
        summary: translated.summary,
        effectCounts: translated.effectCounts,
        photoAssets: photoMaterials.length,
        audioIncluded,
        warning: "Format draft masih eksperimental."
      }, null, 2)
    );

    zip.file(
      "README.txt",
      "REY AM TO CAPCUT\n\n" +
      "draft_content.json\n" +
      "draft_meta_info.json\n" +
      "REY_MEDIA/\n" +
      "REY_CONVERSION_REPORT.json\n"
    );

    status("Membuat ZIP...");

    const base64 = await zip.generateAsync({
      type: "base64",
      compression: "DEFLATE",
      compressionOptions: { level: 5 }
    });

    const filename = "REY-CAPCUT-PROJECT-V5.zip";

    const result = await Filesystem.writeFile({
      path: filename,
      data: base64,
      directory: Directory.Cache,
      recursive: true
    });

    status("ZIP berhasil dibuat. Membuka menu berbagi...");

    await Share.share({
      title: "REY AM TO CAPCUT V5",
      text: "Paket proyek hasil konversi.",
      url: result.uri,
      dialogTitle: "Bagikan proyek CapCut"
    });

    status(
      "PAKET BERHASIL!\n\n" +
      "Foto: " + photoMaterials.length + "\n" +
      "Audio: " + (audioIncluded ? "Ada" : "Tidak ada") + "\n" +
      "File: " + filename
    );

  } catch (error) {
    status("GAGAL:\n" + error.message);
  }
});
