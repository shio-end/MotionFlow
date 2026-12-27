<p align="center">
  <img src="icons/motionflow-512.png" width="116" alt="โลโก้ MotionFlow">
</p>
<h1 align="center">MotionFlow</h1>
<p align="center">
  ตัดต่อวิดีโอและสร้างภาพเคลื่อนไหวบนมือถือ แท็บเล็ต และเว็บ<br>
  <strong>1.2.1-test</strong> · Android 8.0+ · GPL-3.0-only
</p>
<p align="center">
  <a href="https://github.com/shio-end/MotionFlow/raw/refs/heads/main/dist/MotionFlow.apk"><strong>ดาวน์โหลด MotionFlow.apk</strong></a>
  · <a href="android/AI.md">คู่มือ AI และ MCP</a>
  · <a href="CHANGELOG.md">ประวัติการอัปเดต</a>
</p>

<p align="center">
  <img src="docs/home.png" width="30%" alt="หน้าแรกของ MotionFlow">
  <img src="docs/editor.png" width="30%" alt="เลเยอร์โลโก้ MotionFlow บนไทม์ไลน์">
  <img src="docs/assistant.png" width="30%" alt="หน้าต่างคำสั่ง MotionFlow AI">
</p>

## เริ่มตัดต่อ

1. ติดตั้ง [MotionFlow.apk](https://github.com/shio-end/MotionFlow/raw/refs/heads/main/dist/MotionFlow.apk) แล้วเปิดแอปที่มีไอคอนแถบฟิล์มสีฟ้าล้อมปุ่มเล่น แตะโลโก้หน้าแรกเพื่อตรวจสอบรุ่นหรือเปิดคู่มือ
2. แตะ **เริ่มโปรเจกต์ใหม่** ตั้งขนาดและอัตราเฟรม แล้วแตะ **สร้างโปรเจกต์**
3. ในหน้าตัดต่อ แตะ **✦ AI** แล้วเลือก **+ สื่อ** เพื่อนำเข้าคลิปจากเครื่อง ลองใช้คลิปยาวกว่า 5 วินาที
4. เลือก **บนเครื่อง** พิมพ์ `ตัดออก 1-3` แล้วแตะ **ตัดต่อทันที** แอปจะตัดช่วงวินาทีที่ 1 ถึง 3 และเลื่อนส่วนที่เหลือของเลเยอร์นั้นมาต่อกัน ลองเล่นดูรอยต่อหรือแตะ **ย้อนกลับ** เพื่อคืนคลิป
5. ส่งออกวิดีโอเมื่อตัดต่อเสร็จ หากต้องการกลับมาแก้ไข ให้ส่งออก **ชุดรวมโปรเจกต์** เป็นไฟล์ `.omproj` ด้วย

## เครื่องมือตัดต่อ

- วางรูปภาพ คลิป เสียง ข้อความ และรูปทรงเป็นเลเยอร์ เพิ่มโลโก้ MotionFlow ได้จากเมนูรูปร่าง
- กำหนดการเคลื่อนไหวด้วยคีย์เฟรมและกราฟความเร็ว ใช้มาสก์ เอฟเฟกต์ และกล้อง 3 มิติ
- เปิดแท็บ **บทเรียน** เพื่อดูวิธีใช้เครื่องมือทีละขั้นตอน

| โหมด | ใช้ทำอะไร | สิ่งที่ต้องใช้ |
| --- | --- | --- |
| บนเครื่อง | แบ่งคลิป ตัดบางช่วง ปรับเสียง หรือตัดช่วงเงียบด้วย Smart Cut | ใช้คำสั่งไทยหรืออังกฤษตาม [ตัวอย่าง](android/AI.md) โดยไม่ใช้คีย์ |
| Cloud AI | อธิบายสิ่งที่ต้องการด้วยภาษาทั่วไป แล้วตรวจแผนก่อนยืนยัน | APK, อินเทอร์เน็ต และคีย์ OpenAI หรือ Gemini ของผู้ใช้ |
| MCP | ให้ไคลเอนต์อ่านข้อมูลไทม์ไลน์และเสนอรายการแก้ไขเพื่อยืนยันบนมือถือ | APK และไคลเอนต์ที่จับคู่ด้วยโทเคนของเซสชัน |

Cloud AI ส่งคำสั่งและข้อมูลประกอบของไทม์ไลน์ไปยังผู้ให้บริการที่เลือก ไฟล์สื่อและชื่อไฟล์อยู่ในเครื่อง บริการภายนอกอาจคิดค่าใช้จ่ายตามบัญชีของผู้ใช้ ดูวิธีเชื่อมต่อและขอบเขตข้อมูลใน [คู่มือ MotionFlow AI](android/AI.md)

## การอัปเดตและข้อมูลโปรเจกต์

รุ่นนี้เป็นรุ่นทดสอบ โปรเจกต์บนเว็บกับใน APK เก็บแยกกัน **สำรองงานเป็นไฟล์ .omproj ก่อนเปลี่ยนรุ่นหรือลบแอป** การถอนการติดตั้งจะลบข้อมูลที่อยู่ในแอป

APK ในคลังนี้ใช้แพ็กเกจและลายเซ็นเดียวกับรุ่น 1.1 และ 1.2.0 ที่เผยแพร่ในคลังนี้ ผู้ใช้รุ่น 1.0 ให้อ่าน[วิธีย้ายโปรเจกต์](android/README.md#moving-projects-from-10) ก่อนลบแอปเดิม ความละเอียดและรูปแบบวิดีโอที่ใช้ได้ขึ้นกับอุปกรณ์และ Android System WebView

## Web and Android development

MotionFlow is a video and motion graphics editor maintained in [shio-end/MotionFlow](https://github.com/shio-end/MotionFlow). The Android package runs the bundled editor in WebView and uses the Android file picker for imports and exports.

Serve the repository root locally, then open [localhost](http://localhost:8000/) in a current Chromium browser. PWA installation requires a supported browser on localhost or HTTPS. External resources and some codecs require network access or device support.

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

See [Android build and test instructions](android/README.md) for the SDK, signing details and regression checks. A fresh build environment creates a different test key. For feedback, [open an issue](https://github.com/shio-end/MotionFlow/issues) with the app version, device, screen orientation and steps to reproduce. Remove personal media, keys and tokens before sharing examples.

## Credits and license

MotionFlow is based on [Open Motion](https://github.com/Hada45/Open-Motion) by Hada45 and contributors. MotionFlow is distributed under [GPL-3.0-only](LICENSE). See [third-party notices](THIRD_PARTY_NOTICES.txt) for component credits and the historical MIT notice. The original project format identifiers are retained for compatibility.
