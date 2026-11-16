package com.saeropharm.game.console;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.saeropharm.game.common.ApiException;
import com.saeropharm.game.support.MutableClock;
import java.nio.file.Files;
import java.nio.file.Path;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.mock.web.MockMultipartFile;

class LocalMediaStorageTest {

    @TempDir
    Path dir;

    LocalMediaStorage storage() {
        return new LocalMediaStorage(dir.toString(), "https://game.example",
                MutableClock.seoul("2026-11-11T10:00:00+09:00"));
    }

    @Test
    void store_png_returnsUrl_andFileExists() throws Exception {
        String url = storage().store(new MockMultipartFile("file", "cell.PNG", "image/png", new byte[] {1, 2, 3}));
        assertThat(url).startsWith("https://game.example/media/202611/").endsWith(".png");
        String relative = url.substring("https://game.example/media/".length());
        assertThat(Files.readAllBytes(dir.resolve(relative))).containsExactly(1, 2, 3);
    }

    @Test
    void store_exe_rejected() {
        assertThatThrownBy(() -> storage().store(new MockMultipartFile("file", "evil.exe", "application/octet-stream",
                new byte[] {1})))
                .isInstanceOf(ApiException.class).extracting("code").isEqualTo("MEDIA_INVALID");
    }

    @Test
    void store_svg_rejected_becauseScriptsRunOnGameOrigin() {
        assertThatThrownBy(() -> storage().store(new MockMultipartFile("file", "x.svg", "image/svg+xml",
                "<svg onload=\"alert(1)\"/>".getBytes())))
                .isInstanceOf(ApiException.class).extracting("code").isEqualTo("MEDIA_INVALID");
    }

    @Test
    void store_tooLarge_rejected() {
        byte[] big = new byte[2 * 1024 * 1024 + 1];
        assertThatThrownBy(() -> storage().store(new MockMultipartFile("file", "big.png", "image/png", big)))
                .isInstanceOf(ApiException.class).extracting("code").isEqualTo("MEDIA_INVALID");
    }

    @Test
    void store_empty_rejected() {
        assertThatThrownBy(() -> storage().store(new MockMultipartFile("file", "x.png", "image/png", new byte[0])))
                .isInstanceOf(ApiException.class).extracting("code").isEqualTo("MEDIA_INVALID");
    }
}
