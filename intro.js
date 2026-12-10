(() => {
    const intro = document.querySelector("#svj-intro");
    const video = document.querySelector("#svj-intro-video");
    const source = video?.querySelector("source");
    const homepage = document.querySelector("#homepage");
    const skipButton = document.querySelector("#intro-skip");
    const soundButton = document.querySelector("#intro-sound");
    const galleryImages = intro?.querySelectorAll(".intro__tile img");
    const sessionKey = "svj-intro-played";
    const fadeDuration = 900;
    const startupTimeout = 6000;

    if (!intro || !video || !source || !homepage || !skipButton || !soundButton || !galleryImages) {
        return;
    }

    const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let startupTimer;
    let hasStarted = false;
    let isFinished = false;

    const finishIntro = (animate = true) => {
        if (isFinished) {
            return;
        }

        isFinished = true;
        window.clearTimeout(startupTimer);
        video.pause();
        intro.classList.add("is-departing");

        if (!animate) {
            intro.hidden = true;
            document.body.classList.remove("intro-playing");
            if (homepage.inert !== undefined) {
                homepage.inert = false;
            }
            return;
        }

        window.setTimeout(() => {
            intro.hidden = true;
            intro.classList.remove("is-departing");
            document.body.classList.remove("intro-playing");
            if (homepage.inert !== undefined) {
                homepage.inert = false;
            }
        }, fadeDuration);
    };

    const markAsPlayed = () => {
        try {
            window.sessionStorage.setItem(sessionKey, "true");
        } catch (error) {
            console.warn("The intro could not be saved for this browser session.", error);
        }
    };

    const startIntro = () => {
        if (hasStarted || isFinished) {
            return;
        }

        hasStarted = true;
        markAsPlayed();
        createGalleryStills();
    };

    const seekVideoTo = (media, time) => new Promise((resolve, reject) => {
        const cleanup = () => {
            media.removeEventListener("seeked", onSeeked);
            media.removeEventListener("error", onError);
        };
        const onSeeked = () => {
            if (Math.abs(media.currentTime - time) > 0.1) {
                return;
            }

            cleanup();
            resolve();
        };
        const onError = () => {
            cleanup();
            reject(new Error("The video could not seek to the requested frame."));
        };

        media.addEventListener("seeked", onSeeked);
        media.addEventListener("error", onError, { once: true });
        media.currentTime = time;

        if (!media.seeking && Math.abs(media.currentTime - time) <= 0.1) {
            onSeeked();
        }
    });

    const createGalleryStills = async () => {
        const stillsVideo = document.createElement("video");
        stillsVideo.muted = true;
        stillsVideo.preload = "auto";
        stillsVideo.src = video.currentSrc || source.src;

        try {
            await new Promise((resolve, reject) => {
                stillsVideo.addEventListener("loadedmetadata", resolve, { once: true });
                stillsVideo.addEventListener("error", reject, { once: true });
                stillsVideo.load();
            });

            const canvas = document.createElement("canvas");
            const scale = Math.min(1, 720 / stillsVideo.videoWidth);
            canvas.width = Math.round(stillsVideo.videoWidth * scale);
            canvas.height = Math.round(stillsVideo.videoHeight * scale);
            const context = canvas.getContext("2d");

            if (!context) {
                throw new Error("Canvas is unavailable for gallery stills.");
            }

            for (const image of galleryImages) {
                const fraction = Number(image.dataset.frame);
                const time = Math.min(stillsVideo.duration * fraction, Math.max(0, stillsVideo.duration - 0.1));

                await seekVideoTo(stillsVideo, time);

                context.drawImage(stillsVideo, 0, 0, canvas.width, canvas.height);
                image.src = canvas.toDataURL("image/webp", 0.8);
                image.closest(".intro__tile")?.classList.add("is-ready");
            }
        } catch (error) {
            console.warn("Gallery stills could not be created from the intro video.", error);
        } finally {
            stillsVideo.removeAttribute("src");
            stillsVideo.load();
        }
    };

    const waitForVideoEvent = (eventName) => new Promise((resolve, reject) => {
        const cleanup = () => {
            video.removeEventListener(eventName, onReady);
            video.removeEventListener("error", onError);
        };
        const onReady = () => {
            cleanup();
            resolve();
        };
        const onError = () => {
            cleanup();
            reject(new Error("The intro video failed before playback."));
        };

        video.addEventListener(eventName, onReady, { once: true });
        video.addEventListener("error", onError, { once: true });
    });

    if (prefersReducedMotion) {
        return;
    }

    try {
        if (window.sessionStorage.getItem(sessionKey)) {
            return;
        }
    } catch (error) {
        console.warn("The intro was skipped because session storage is unavailable.", error);
        return;
    }

    intro.hidden = false;
    document.body.classList.add("intro-playing");
    if (homepage.inert !== undefined) {
        homepage.inert = true;
    }
    skipButton.focus();
    video.addEventListener("playing", startIntro, { once: true });
    video.addEventListener("ended", () => finishIntro(), { once: true });
    video.addEventListener("error", () => finishIntro(false), { once: true });
    source.addEventListener("error", () => finishIntro(false), { once: true });
    skipButton.addEventListener("click", () => {
        markAsPlayed();
        finishIntro();
    });
    soundButton.addEventListener("click", () => {
        video.muted = !video.muted;
        soundButton.setAttribute("aria-pressed", String(!video.muted));
        soundButton.textContent = video.muted ? "Sound off · enable sound" : "Sound on · turn off";
    });

    video.preload = "auto";

    (async () => {
        try {
            if (video.readyState < 1) {
                await waitForVideoEvent("loadedmetadata");
            }

            if (!isFinished) {
                await video.play();
            }
        } catch (error) {
            if (!isFinished) {
                console.warn("The intro video could not autoplay; continuing to the homepage.", error);
                finishIntro(false);
            }
        }
    })();
    startupTimer = window.setTimeout(() => {
        if (!hasStarted) {
            console.warn("The intro video did not start in time; continuing to the homepage.");
            finishIntro(false);
        }
    }, startupTimeout);
})();
