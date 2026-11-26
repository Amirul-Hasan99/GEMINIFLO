import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { Presentation, PresentationFile } from '@oai/artifact-tool';

const root = 'C:/Users/VIVOBOOK/Documents/TUGAS KAMPUS NOW/GEMINIFLO';
const build = path.join(root,'.ppt-build');
const assets = path.join(build,'assets');
const outDir = path.join(root,'presentasi');
const finalPath = path.join(outDir,'Presentasi_GEMINIFLO_B_Amirul_Hasan_Waterfall.pptx');
const previewDir = path.join(build,'previews');
await fs.mkdir(previewDir,{recursive:true}); await fs.mkdir(outDir,{recursive:true});
const assetBytes = new Map();
for (const f of await fs.readdir(assets)) {
  if (/\.(png|jpe?g)$/i.test(f)) assetBytes.set(f,new Uint8Array(await fs.readFile(path.join(assets,f))));
}
const P = Presentation.create({slideSize:{width:1280,height:720}});
const C={green:'#0D3B2E',deep:'#082E24',mint:'#DCEFE6',gold:'#D6AA4C',cream:'#FBF8F2',ink:'#172821',muted:'#66746D',white:'#FFFFFF',line:'#E7E2D8',rose:'#F7E6E8'};
const font='Aptos';
function shape(s,geo,x,y,w,h,fill='none',lineFill='none',lw=0,radius){return s.shapes.add({geometry:geo,position:{left:x,top:y,width:w,height:h},fill,line:{style:'solid',fill:lineFill,width:lw},...(radius?{borderRadius:radius}:{})});}
function text(s,txt,x,y,w,h,size,color=C.ink,bold=false,align='left',opts={}){const z=shape(s,'textbox',x,y,w,h);z.text=txt;z.text.style={fontSize:size,color,bold,typeface:font,alignment:align,verticalAlignment:opts.valign||'middle',wrap:'square',autoFit:'shrinkText',insets:opts.insets??0,lineSpacing:opts.lineSpacing||1.1};return z;}
function card(s,x,y,w,h,fill=C.white){shape(s,'roundRect',x,y,w,h,fill,C.line,1,18);}
function base(title,kicker='GEMINIFLO • MOBILE APPLICATION'){const s=P.slides.add();s.background.fill=C.cream;shape(s,'rect',0,0,1280,12,{type:'gradient',gradientKind:'linear',angleDeg:0,stops:[{offset:0,color:C.green},{offset:100000,color:C.gold}]});text(s,kicker,60,35,900,22,14,C.green,true);text(s,title,60,68,1160,54,34,C.ink,true);shape(s,'line',60,132,1160,1,'none',C.line,1);text(s,'GEMINIFLO  |  B. AMIRUL HASAN  •  23103041006',60,682,900,18,11,C.muted);text(s,String(P.slides.items.length).padStart(2,'0'),1170,678,50,22,14,C.green,true,'right');return s;}
function addImage(s,name,x,y,w,h,fit='contain',alt=name){const ext=path.extname(name).toLowerCase();const contentType=ext==='.png'?'image/png':'image/jpeg';s.images.add({blob:assetBytes.get(name),contentType,alt,fit,position:{left:x,top:y,width:w,height:h},geometry:'roundRect',borderRadius:14});}
function bullets(s,items,x,y,w,size=21,color=C.ink,gap=50){items.forEach((t,i)=>{shape(s,'ellipse',x,y+i*gap+8,10,10,C.gold);text(s,t,x+24,y+i*gap,w-24,gap-4,size,color,false,'left',{valign:'top',lineSpacing:1.05});});}
function notes(s,txt){s.speakerNotes.text=txt;}

// 1 Cover
{
 const s=P.slides.add();s.background.fill={type:'gradient',gradientKind:'linear',angleDeg:0,stops:[{offset:0,color:C.deep},{offset:100000,color:C.green}]};
 shape(s,'ellipse',895,0,385,385,'#FFFFFF/7');shape(s,'ellipse',0,530,190,190,'#D6AA4C/12');
 shape(s,'roundRect',72,72,1136,576,'#FFFFFF/8','#FFFFFF/18',1,28);
 addImage(s,'logo-unwahas.jpg',102,101,112,112,'contain','Lambang Universitas Wahid Hasyim');
 text(s,'UNIVERSITAS WAHID HASYIM',228,114,600,26,19,C.white,true);text(s,'TUGAS MATA KULIAH • MOBILE APPLICATION',228,145,700,23,14,'#E4C87E',true);
 text(s,'PENGEMBANGAN APLIKASI\nGEMINIFLO',102,258,900,136,48,C.white,true,'left',{valign:'middle',lineSpacing:1.0});
 text(s,'Pemesanan dan Persewaan Papan Bunga Berbasis Mobile',105,408,800,40,24,'#DDE9E2');
 shape(s,'roundRect',102,493,632,94,'#FFFFFF/12','#FFFFFF/18',1,18);
 text(s,'B. Amirul Hasan',126,506,270,30,21,C.white,true);text(s,'NIM 23103041006  •  Kelas A1',126,542,460,25,17,'#E7EDE9');
 text(s,'Flutter  ·  Vercel Functions  ·  Neon PostgreSQL',790,550,350,25,15,'#E7EDE9',false,'right');
 notes(s,'Presentasi tugas mata kuliah Mobile Application. Logo institusi digunakan sebagai identitas pada sampul. Isi diadaptasi dari paper JINRPL yang dilampirkan. Logo: https://images.glints.com/unsafe/1200x0/glints-dashboard.oss-ap-southeast-1.aliyuncs.com/company-logo/4891a40d0d57ecb1117137003258cfe9.jpg');
}
// 2 background
{
 const s=base('Latar Belakang dan Tujuan');
 card(s,60,164,546,450);text(s,'MASALAH LAYANAN',90,188,400,30,15,C.green,true);
 text(s,'Rincian pesanan perlu tercatat dalam satu alur yang mudah ditelusuri.',90,230,465,82,27,C.ink,true,'left',{valign:'top'});
 bullets(s,['Detail acara dan ucapan dapat tersebar di percakapan.','Status booking dan pembayaran perlu dipantau terpisah.','Admin perlu melihat identitas pelanggan bersama rincian transaksi.'],90,340,470,20,C.ink,70);
 card(s,635,164,585,450,C.green);text(s,'TUJUAN PENGEMBANGAN',668,190,480,30,15,'#E4C87E',true);
 text(s,'Menyatukan pemesanan papan bunga dalam layanan mobile.',668,234,500,100,30,C.white,true,'left',{valign:'top'});
 text(s,'GEMINIFLO menghubungkan pemilihan produk, pengisian booking, pembayaran, dan pengelolaan admin dengan data terpusat.',668,368,500,120,21,'#E6EFEA',false,'left',{valign:'top'});
 notes(s,'Latar belakang dan tujuan diringkas dari bagian Pendahuluan pada paper.');
}
// 3 waterfall method
{
 const s=base('Metode Pengembangan Waterfall');
 card(s,60,158,560,470);addImage(s,'waterfall_reference.png',82,178,516,330,'contain','Diagram tahapan Waterfall dari gambar referensi pengguna');
 text(s,'Gambar menunjukkan lima tahap pengembangan yang berurutan.',90,530,500,50,18,C.muted,false,'center');
 text(s,'PENERAPAN PADA GEMINIFLO',670,166,540,28,15,C.green,true);
 const steps=[['1','Analisis kebutuhan','Kebutuhan pelanggan dan admin dipetakan.'],['2','Desain','Antarmuka, arsitektur, alur, dan data dirancang.'],['3','Pengembangan','Flutter, API, dan Neon PostgreSQL diimplementasikan.'],['4','Pengujian','Fungsi dan keterhubungan data diperiksa.'],['5','Pemeliharaan','Perbaikan dan penyesuaian setelah aplikasi digunakan.']];
 steps.forEach((a,i)=>{const y=208+i*76;card(s,664,y,556,66,i===2?C.mint:C.white);shape(s,'ellipse',680,y+14,36,36,i===4?C.gold:C.green);text(s,a[0],680,y+14,36,36,16,C.white,true,'center');text(s,a[1],734,y+8,440,24,18,C.green,true);text(s,a[2],734,y+34,448,26,15,C.muted,false);});
 text(s,'Tahapan dilakukan bertahap; pemeliharaan menjadi tindak lanjut setelah aplikasi digunakan.',680,602,520,40,15,C.ink,false,'left',{valign:'top'});
 notes(s,'Metode pengembangan diringkas dari tahapan Waterfall pada gambar referensi pengguna dan disesuaikan dengan isi paper: analisis kebutuhan, desain, implementasi, pemeriksaan fungsi, serta pemeliharaan sebagai tindak lanjut setelah aplikasi digunakan.');
}
// 4 architecture
{
 const s=base('Arsitektur Aplikasi');
 card(s,60,158,698,470);addImage(s,'image1.png',88,178,640,420,'contain','Diagram arsitektur aplikasi GEMINIFLO dari paper');
 text(s,'PEMBAGIAN KOMPONEN',800,174,400,26,15,C.green,true);
 const parts=[['Aplikasi Flutter','Antarmuka, navigasi, interaksi pelanggan dan admin'],['Vercel Functions','API, validasi sesi, hak akses, dan logika bisnis'],['Neon PostgreSQL','Penyimpanan akun, produk, booking, dan pembayaran']];
 parts.forEach((p,i)=>{const y=222+i*124;card(s,798,y,422,104,i===1?C.mint:C.white);text(s,p[0],820,y+15,380,27,21,C.green,true);text(s,p[1],820,y+49,380,43,16,C.muted,false,'left',{valign:'top'});if(i<2){text(s,'↓',975,y+100,50,24,22,C.gold,true,'center');}});
 notes(s,'Diagram arsitektur diambil dari Gambar 3.1 dalam paper. Backend memakai konfigurasi lingkungan server untuk koneksi basis data.');
}
// 5 flow
{
 const s=base('Alur Autentikasi, Booking, dan Pembayaran');
 card(s,60,158,674,470);addImage(s,'image2.png',88,174,620,438,'contain','Flowchart autentikasi, booking, dan pembayaran dari paper');
 text(s,'URUTAN PROSES',780,174,400,26,15,C.green,true);
 const steps=[['1','Masuk atau daftar'],['2','Pilih papan bunga'],['3','Isi detail acara dan alamat'],['4','Kirim booking'],['5','Transfer dan unggah bukti'],['6','Admin verifikasi pembayaran']];
 steps.forEach((a,i)=>{const y=217+i*61;shape(s,'ellipse',786,y,36,36,i===5?C.gold:C.green);text(s,a[0],786,y,36,36,16,C.white,true,'center');text(s,a[1],842,y,350,36,19,C.ink,i===5);});
 notes(s,'Flowchart diambil dari Gambar 3.2 dalam paper. Pembayaran yang dijelaskan menggunakan unggah bukti dan pemeriksaan manual oleh admin.');
}
// 6 UI catalog
{
 const s=base('Antarmuka Pelanggan: Masuk dan Katalog');
 card(s,60,160,475,490);addImage(s,'image4.jpeg',84,178,190,432,'contain','Screenshot login GEMINIFLO');addImage(s,'image6.jpeg',300,178,210,432,'contain','Screenshot beranda pelanggan GEMINIFLO');
 text(s,'Dari autentikasi ke beranda',586,190,600,42,28,C.green,true);
 bullets(s,['Login memakai username atau email dan kata sandi.','Beranda mengarahkan pengguna ke katalog dan pesanan.','Alur katalog menampilkan foto produk, nama, harga, dan akses detail.','Pengguna membandingkan pilihan sebelum memulai booking.'],586,260,570,22,C.ink,76);
 notes(s,'UI login dan beranda diambil dari paper, Gambar 4.2 dan 4.4. Deskripsi katalog merujuk Gambar 4.5.');
}
// 7 booking payment
{
 const s=base('Antarmuka Pelanggan: Booking dan Pembayaran');
 const imgs=[['image8.jpeg','Formulir booking'],['image9.jpeg','Konfirmasi booking'],['image10.jpeg','Metode pembayaran'],['image11.jpeg','Unggah bukti']];
 imgs.forEach((it,i)=>{const x=60+i*298;card(s,x,164,270,470);addImage(s,it[0],x+28,180,214,340,'contain',it[1]);text(s,String(i+1).padStart(2,'0'),x+25,535,42,28,18,C.gold,true);text(s,it[1],x+70,532,180,52,17,C.green,true,'left',{valign:'middle'});});
 notes(s,'Screenshot diambil dari Gambar 4.6–4.9 dalam paper. Booking mencatat kebutuhan acara, sedangkan pembayaran ditindaklanjuti dengan unggah bukti transfer.');
}
// 8 status/profile
{
 const s=base('Antarmuka Pelanggan: Status Pesanan dan Profil');
 card(s,60,164,600,476);addImage(s,'image12.jpeg',82,181,246,430,'contain','Daftar status pesanan pelanggan');addImage(s,'image14.jpeg',368,181,260,430,'contain','Panel profil pelanggan');
 text(s,'Informasi akun terhubung dengan layanan',710,187,480,70,27,C.green,true,'left',{valign:'top'});
 bullets(s,['Status booking membantu pelanggan memantau pesanan.','Profil menyediakan pintasan pengaturan akun dan alamat.','Data profil dapat diperbarui sesuai kebutuhan pengguna.'],710,286,470,21,C.ink,92);
 card(s,710,548,470,74,C.mint);text(s,'Booking tersimpan atas akun pembuatnya.',732,560,430,48,19,C.green,true);
 notes(s,'Screenshot status pesanan dan profil diambil dari Gambar 4.10 dan 4.12 pada paper.');
}
// 9 admin
{
 const s=base('Antarmuka Admin: Pemantauan dan Pengelolaan');
 const a=[['image18.jpeg','Dashboard'],['image19.jpeg','Booking'],['image20.jpeg','Produk'],['image21.jpeg','Verifikasi']];
 a.forEach((it,i)=>{const x=60+i*298;card(s,x,160,270,424);addImage(s,it[0],x+22,176,226,322,'contain',`Panel admin ${it[1]}`);text(s,it[1],x+22,516,226,36,20,C.green,true,'center');});
 text(s,'Admin meninjau booking, mengelola katalog, dan memeriksa bukti pembayaran sebelum memperbarui status transaksi.',80,606,1120,48,20,C.ink,false,'center');
 notes(s,'Screenshot admin diambil dari Gambar 4.16–4.19 pada paper. Verifikasi pembayaran masih dilakukan secara manual oleh admin.');
}
// 10 conclusion
{
 const s=P.slides.add();s.background.fill={type:'gradient',gradientKind:'linear',angleDeg:0,stops:[{offset:0,color:C.deep},{offset:100000,color:C.green}]};
 shape(s,'ellipse',930,0,350,350,'#FFFFFF/7');text(s,'KESIMPULAN',72,58,700,28,15,'#E4C87E',true);text(s,'GEMINIFLO menyatukan alur pemesanan papan bunga.',72,104,1060,90,38,C.white,true,'left',{valign:'top'});
 const items=['Flutter menyediakan pengalaman mobile untuk pelanggan dan admin.','API serverless menghubungkan aplikasi dengan Neon PostgreSQL.','Booking dan pembayaran memiliki status terpisah; bukti diperiksa admin.'];
 items.forEach((it,i)=>{const y=240+i*92;shape(s,'roundRect',72,y,790,70,'#FFFFFF/12','#FFFFFF/15',1,16);shape(s,'ellipse',92,y+17,36,36,C.gold);text(s,String(i+1),92,y+17,36,36,17,C.deep,true,'center');text(s,it,150,y+11,680,50,21,C.white,false);});
 shape(s,'roundRect',900,240,300,278,'#FFFFFF/10','#FFFFFF/15',1,20);text(s,'PENGEMBANGAN LANJUTAN',926,265,250,38,14,'#E4C87E',true);text(s,'Evaluasi pada berbagai perangkat, kestabilan API, keamanan sesi, dan kemudahan penggunaan.',926,326,245,150,22,C.white,true,'left',{valign:'top'});
 text(s,'Terima kasih',72,593,500,55,30,C.white,true);text(s,'B. Amirul Hasan  •  A1  •  23103041006',72,650,700,25,15,'#DDE9E2');
 notes(s,'Kesimpulan dan arah pengembangan diringkas dari kesimpulan paper.');
}
if(P.slides.items.length!==10) throw new Error(`Expected 10 slides, got ${P.slides.items.length}`);
for(let i=0;i<P.slides.items.length;i++){const blob=await P.export({slide:P.slides.items[i],format:'png',scale:1});await fs.writeFile(path.join(previewDir,`slide-${String(i+1).padStart(2,'0')}.png`),new Uint8Array(await blob.arrayBuffer()));}
const deck=await PresentationFile.exportPptx(P);await deck.save(path.join(build,'draft.pptx'));
const {finalizePresentation}=await import(pathToFileURL('C:/Users/VIVOBOOK/.codex/plugins/cache/openai-primary-runtime/presentations/26.1025.11240/skills/Presentations/container_tools/artifact_tool_utils.mjs').href);
const result=await finalizePresentation({workspaceDir:root,candidatePath:path.join(build,'draft.pptx'),finalPath,pythonExecutable:'C:/Users/VIVOBOOK/.cache/codex-runtimes/codex-primary-runtime/dependencies/python/python.exe',integrityValidatorPath:'C:/Users/VIVOBOOK/.codex/plugins/cache/openai-primary-runtime/presentations/26.1025.11240/skills/Presentations/container_tools/inspect_presentation_package_integrity.py',layoutValidatorPath:'C:/Users/VIVOBOOK/.codex/plugins/cache/openai-primary-runtime/presentations/26.1025.11240/skills/Presentations/container_tools/inspect_presentation_layout_geometry.py',layoutArgs:['--expected-slide-size-emu','12192000,6858000','--validate-bullet-geometry','--validate-heading-fit'],requiredNativeTableOwnerSlides:[],requiredNativeChartOwnerSlides:[],fontPolicy:{basis:'design',families:[font]},verifyArtifactToolImport:true,receiptPath:path.join(build,'validation-waterfall.json')});
console.log(JSON.stringify({finalPath,slides:P.slides.items.length,result},null,2));


