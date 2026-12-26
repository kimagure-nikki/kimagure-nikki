// 日記データを保存する
// 日記の文章は localStorage、写真は IndexedDB に保存します。
let diaries = JSON.parse(localStorage.getItem("diaries")) || {};

// 現在表示している日付
let currentDate = new Date();
let selectedDate = "";
let editingPhoto = "";

// スライドショー用
let slideshowPhotos = [];
let slideshowIndex = 0;
let slideshowTimer = null;
let isPlaying = false;

// 写真保存用データベース
let diaryDB = null;
let migrationMessageShown = false;

function openDiaryDB() {
    return new Promise((resolve, reject) => {
        const request = indexedDB.open("kimagure-nikki-db", 1);

        request.onupgradeneeded = function(event) {
            const db = event.target.result;
            if (!db.objectStoreNames.contains("photos")) {
                db.createObjectStore("photos", { keyPath: "date" });
            }
        };

        request.onsuccess = function() {
            resolve(request.result);
        };

        request.onerror = function() {
            reject(request.error);
        };
    });
}

function savePhotoBlob(date, blob) {
    return new Promise((resolve, reject) => {
        const transaction = diaryDB.transaction(["photos"], "readwrite");
        transaction.objectStore("photos").put({
            date: date,
            image: blob
        });
        transaction.oncomplete = () => resolve();
        transaction.onerror = () => reject(transaction.error);
        transaction.onabort = () => reject(transaction.error);
    });
}

function getPhotoBlob(date) {
    return new Promise((resolve, reject) => {
        const transaction = diaryDB.transaction(["photos"], "readonly");
        const request = transaction.objectStore("photos").get(date);
        request.onsuccess = () => {
            resolve(request.result ? request.result.image : null);
        };
        request.onerror = () => reject(request.error);
    });
}

function dataURLtoBlob(dataURL) {
    const parts = dataURL.split(",");
    const mime = parts[0].match(/:(.*?);/)[1];
    const binary = atob(parts[1]);
    const bytes = new Uint8Array(binary.length);

    for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
    }

    return new Blob([bytes], { type: mime });
}

function blobToDataURL(blob) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(blob);
    });
}

// 以前 localStorage に保存していた写真を IndexedDB に移す
async function migrateLegacyPhotos() {
    const dates = Object.keys(diaries);
    let changed = false;

    for (const date of dates) {
        const oldPhoto = diaries[date] && diaries[date].photo;

        if (typeof oldPhoto === "string" && oldPhoto.startsWith("data:image")) {
            const blob = dataURLtoBlob(oldPhoto);
            await savePhotoBlob(date, blob);
            delete diaries[date].photo;
            changed = true;
        }
    }

    if (changed) {
        localStorage.setItem("diaries", JSON.stringify(diaries));
    }
}

const migrationReady = openDiaryDB()
    .then(async db => {
        diaryDB = db;
        await migrateLegacyPhotos();
        return true;
    })
    .catch(error => {
        console.error("写真データの準備に失敗しました:", error);

        if (!migrationMessageShown) {
            alert("写真データを読み込めませんでした。ページを再読み込みして、もう一度試してください。");
            migrationMessageShown = true;
        }

        return false;
    });

// 画面を切り替える
function showPage(pageName) {
    const pages = document.querySelectorAll(".page");

    pages.forEach(page => {
        page.classList.add("hidden");
    });

    document.getElementById(pageName).classList.remove("hidden");

    const searchButton = document.getElementById("header-search-button");

    if (searchButton) {
        searchButton.style.display =
            pageName === "search" ? "none" : "block";
    }

    if (pageName === "calendar") displayCalendar();
    if (pageName === "diary") displayDiary(selectedDate);
    if (pageName === "home") displayHomeCalendar();
    if (pageName === "photos") displayPhotos();
}

// 日付を YYYY-MM-DD の形式にする
function formatDate(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
}

// カレンダーを表示する
function displayCalendar() {
    const year = currentDate.getFullYear();
    const month = currentDate.getMonth();

    document.getElementById("month-title").textContent =
        `${year}年 ${month + 1}月`;

    const grid = document.getElementById("calendar-grid");
    grid.innerHTML = "";

    const weekdays = ["日", "月", "火", "水", "木", "金", "土"];

    weekdays.forEach(day => {
        const div = document.createElement("div");
        div.textContent = day;
        grid.appendChild(div);
    });

    const firstDay = new Date(year, month, 1).getDay();
    const lastDate = new Date(year, month + 1, 0).getDate();

    for (let i = 0; i < firstDay; i++) {
        grid.appendChild(document.createElement("div"));
    }

    for (let day = 1; day <= lastDate; day++) {
        const date = new Date(year, month, day);
        const dateString = formatDate(date);
        const button = document.createElement("button");

        button.textContent = day;

        if (diaries[dateString]) {
            button.classList.add("has-diary");
        }

        if (dateString === selectedDate) {
            button.classList.add("selected");
        }

        button.onclick = function() {
            selectedDate = dateString;
            showPage("diary");
        };

        grid.appendChild(button);
    }
}

// 前月・翌月に移動する
function changeMonth(amount) {
    currentDate.setMonth(currentDate.getMonth() + amount);
    displayCalendar();
}

// ホーム画面の小さなカレンダー
function displayHomeCalendar() {
    const calendar = document.getElementById("home-calendar");

    const year = currentDate.getFullYear();
    const month = currentDate.getMonth();

    calendar.innerHTML =
        `<p>${year}年 ${month + 1}月</p>`;

    const days = new Date(year, month + 1, 0).getDate();

    for (let day = 1; day <= days; day++) {
        const date = formatDate(new Date(year, month, day));

        if (diaries[date]) {
            calendar.innerHTML +=
                `<span style="color:#b58b61;">● </span>`;
        }
    }
}

// 日記の入力画面を開く
async function openNewDiary(date = formatDate(new Date())) {
    selectedDate = date;

    await loadDiaryIntoEditor(date);

    showPage("editor");
}

// 指定した日付の日記を入力欄に反映する
async function loadDiaryIntoEditor(date) {
    const ready = await migrationReady;
    if (!ready) return;

    const diary = diaries[date];

    document.getElementById("diary-input-date").value = date;

    document.getElementById("diary-input-text").value =
        diary ? (diary.text || "") : "";

    const photoBlob = await getPhotoBlob(date);

    editingPhoto = photoBlob
        ? await blobToDataURL(photoBlob)
        : "";

    document.getElementById("preview-image").src =
        editingPhoto || "";

    document.getElementById("photo-input").value = "";
}

// 入力画面で日付を変更したとき
document.getElementById("diary-input-date")
    .addEventListener("change", async function() {

        const newDate = this.value;

        if (!newDate) return;

        selectedDate = newDate;

        await loadDiaryIntoEditor(newDate);
    });

// 写真を選択したとき
document.getElementById("photo-input").addEventListener(
    "change", function(event) {

        const file = event.target.files[0];

        if (!file) return;

        const reader = new FileReader();

        reader.onload = function() {
            const image = new Image();

            image.onload = function() {
                const canvas = document.createElement("canvas");

                const maxSize = 1200;

                let width = image.width;
                let height = image.height;

                if (width > maxSize || height > maxSize) {
                    const ratio = Math.min(
                        maxSize / width,
                        maxSize / height
                    );

                    width *= ratio;
                    height *= ratio;
                }

                canvas.width = width;
                canvas.height = height;

                const ctx = canvas.getContext("2d");

                ctx.drawImage(image, 0, 0, width, height);

                editingPhoto = canvas.toDataURL("image/jpeg", 0.7);

                document.getElementById("preview-image").src =
                    editingPhoto;
            };

            image.onerror = function() {
                alert("この写真を読み込めませんでした。別の写真を選んでください。");
            };

            image.src = reader.result;
        };

        reader.readAsDataURL(file);
    }
);

// 日記を保存する
async function saveDiary() {
    const ready = await migrationReady;

    if (!ready) {
        alert("写真の保存準備ができていません。ページを再読み込みしてください。");
        return;
    }

    const date =
        document.getElementById("diary-input-date").value;

    const text =
        document.getElementById("diary-input-text").value;

    if (!date) {
        alert("日付を選択してください。");
        return;
    }

    if (!text.trim() && !editingPhoto) {
        alert("日記か写真を入力してください。");
        return;
    }

    const previousDiary = diaries[date]
        ? { ...diaries[date] }
        : null;

    const hadPhoto = !!(await getPhotoBlob(date));

    try {
        if (editingPhoto) {
            await savePhotoBlob(date, dataURLtoBlob(editingPhoto));
        }

        diaries[date] = {
            text: text
        };

        localStorage.setItem("diaries", JSON.stringify(diaries));

        selectedDate = date;

        alert("日記を保存しました！");

        showPage("diary");

    } catch (error) {
        if (previousDiary) {
            diaries[date] = previousDiary;
        } else {
            delete diaries[date];
        }

        if (!hadPhoto && editingPhoto) {
            try {
                const transaction =
                    diaryDB.transaction(["photos"], "readwrite");

                transaction.objectStore("photos").delete(date);
            } catch (deleteError) {
                console.error(deleteError);
            }
        }

        alert("保存できませんでした。空き容量を確認して、もう一度試してください。");
    }
}

// 日記を表示する
async function displayDiary(date) {
    const ready = await migrationReady;
    if (!ready) return;

    if (!date) {
        const dates = Object.keys(diaries).sort();

        date = dates[dates.length - 1] || "";

        selectedDate = date;
    }

    const diary = diaries[date];

    const dateTitle = document.getElementById("diary-date");
    const text = document.getElementById("display-text");
    const photo = document.getElementById("display-photo");
    const message = document.getElementById("photo-message");

    if (!diary) {
        if (date) {
            const parts = date.split("-");

            dateTitle.textContent =
                `${parts[0]}年 ${Number(parts[1])}月 ${Number(parts[2])}日の日記`;
        } else {
            dateTitle.textContent = "日記を選択してください";
        }

        text.textContent = "この日の日記はまだありません。";

        photo.style.display = "none";
        message.style.display = "block";

        document.getElementById("edit-button").style.display = "none";

        document.getElementById("create-diary-button").style.display = "block";

        return;
    }

    document.getElementById("create-diary-button").style.display = "none";

    const parts = date.split("-");

    dateTitle.textContent =
        `${parts[0]}年 ${Number(parts[1])}月 ${Number(parts[2])}日の日記`;

    text.textContent = diary.text || "";

    const photoBlob = await getPhotoBlob(date);

    if (selectedDate !== date) return;

    if (photoBlob) {
        photo.src = await blobToDataURL(photoBlob);
        photo.style.display = "block";
        message.style.display = "none";
    } else {
        photo.style.display = "none";
        message.style.display = "block";
    }

    document.getElementById("edit-button").style.display = "inline-block";
}

// 日記を編集する
function editDiary() {
    if (selectedDate) {
        openNewDiary(selectedDate);
    }
}

// 前の日・次の日に移動する
function changeDiaryDate(amount) {
    let date;

    if (selectedDate) {
        date = new Date(selectedDate + "T00:00:00");
    } else {
        date = new Date();
    }

    date.setDate(date.getDate() + amount);

    selectedDate = formatDate(date);

    displayDiary(selectedDate);
}

// キーワード検索
function searchDiary() {
    const keyword =
        document.getElementById("search-input").value.trim();

    const results =
        document.getElementById("search-results");

    results.innerHTML = "";

    if (!keyword) {
        results.textContent = "検索する言葉を入力してください。";
        return;
    }

    let count = 0;

    for (const date in diaries) {
        const diary = diaries[date];

        if ((diary.text || "").includes(keyword)) {
            const result = document.createElement("div");

            result.className = "search-result";

            const title = document.createElement("h3");
            title.textContent = date;

            const content = document.createElement("p");
            content.textContent = diary.text || "";

            result.appendChild(title);
            result.appendChild(content);

            result.onclick = function() {
                selectedDate = date;
                showPage("diary");
            };

            results.appendChild(result);

            count++;
        }
    }

    if (count === 0) {
        results.textContent = "該当する日記はありません。";
    }
}

// 写真一覧を表示する
async function displayPhotos() {
    const ready = await migrationReady;
    if (!ready) return;

    const container = document.getElementById("photo-gallery");

    container.innerHTML = "";

    const dates = [];

    for (const date of Object.keys(diaries)
        .sort((a, b) => b.localeCompare(a))) {

        const blob = await getPhotoBlob(date);

        if (blob) {
            dates.push({
                date: date,
                blob: blob
            });
        }
    }

    if (dates.length === 0) {
        container.textContent = "まだ写真はありません。";
        return;
    }

    for (const itemData of dates) {
        const date = itemData.date;

        const photoDataURL =
            await blobToDataURL(itemData.blob);

        const item = document.createElement("div");

        item.className = "photo-memory";

        const img = document.createElement("img");

        img.src = photoDataURL;
        img.alt = date + "の写真";

        img.onclick = function() {
            openPhotoModal(photoDataURL);
        };

        const dateText = document.createElement("p");

        const parts = date.split("-");

        dateText.textContent =
            `${parts[0]}年${Number(parts[1])}月${Number(parts[2])}日`;

        item.appendChild(img);
        item.appendChild(dateText);

        container.appendChild(item);
    }
}

// スライドショーを開始する
async function startSlideshow() {
    const ready = await migrationReady;
    if (!ready) return;

    slideshowPhotos = [];

    for (const date of Object.keys(diaries)
        .sort((a, b) => b.localeCompare(a))) {

        if (await getPhotoBlob(date)) {
            slideshowPhotos.push(date);
        }
    }

    if (slideshowPhotos.length === 0) {
        alert("まだ写真がありません。");
        return;
    }

    slideshowIndex = 0;

    document.getElementById("slideshow").classList.remove("hidden");

    await showSlideshowPhoto();

    isPlaying = true;

    updatePlayButton();

    clearInterval(slideshowTimer);

    slideshowTimer = setInterval(nextPhoto, 3000);
}

// 写真を表示する
async function showSlideshowPhoto() {
    if (slideshowPhotos.length === 0) return;

    const date = slideshowPhotos[slideshowIndex];

    const blob = await getPhotoBlob(date);

    if (!blob) return;

    document.getElementById("slideshow-image").src =
        await blobToDataURL(blob);

    const parts = date.split("-");

    document.getElementById("slideshow-date").textContent =
        `${parts[0]}年${Number(parts[1])}月${Number(parts[2])}日`;
}

// 次の写真へ
function nextPhoto() {
    if (slideshowPhotos.length === 0) return;

    slideshowIndex++;

    if (slideshowIndex >= slideshowPhotos.length) {
        slideshowIndex = 0;
    }

    showSlideshowPhoto();
}

// 前の写真へ
function previousPhoto() {
    if (slideshowPhotos.length === 0) return;

    slideshowIndex--;

    if (slideshowIndex < 0) {
        slideshowIndex = slideshowPhotos.length - 1;
    }

    showSlideshowPhoto();
}

// 再生・一時停止を切り替える
function toggleSlideshow() {
    if (isPlaying) {
        clearInterval(slideshowTimer);
        isPlaying = false;
    } else {
        slideshowTimer = setInterval(nextPhoto, 3000);
        isPlaying = true;
    }

    updatePlayButton();
}

// ボタンの文字を変更する
function updatePlayButton() {
    document.getElementById("slideshow-play-button").textContent =
        isPlaying ? "一時停止" : "再生";
}

// スライドショーを閉じる
function closeSlideshow() {
    clearInterval(slideshowTimer);

    slideshowTimer = null;
    isPlaying = false;

    document.getElementById("slideshow").classList.add("hidden");
}

// 写真をクリックしたときに拡大表示
function openPhotoModal(photoSrc) {
    const modal = document.getElementById("photo-modal");
    const modalImage = document.getElementById("modal-photo");

    modalImage.src = photoSrc;

    modal.classList.remove("hidden");
}

// 拡大表示を閉じる
function closePhotoModal() {
    const modal = document.getElementById("photo-modal");

    modal.classList.add("hidden");
}

// 最初にホーム画面を表示
displayHomeCalendar();

// 検索欄でEnterキーを押したとき
document.getElementById("search-input").addEventListener(
    "keydown",
    function(event) {
        if (event.key === "Enter") {
            searchDiary();
        }
    }
);
