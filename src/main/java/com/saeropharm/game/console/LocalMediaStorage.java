package com.saeropharm.game.console;

import com.saeropharm.game.common.ApiException;
import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.time.Clock;
import java.time.YearMonth;
import java.time.format.DateTimeFormatter;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.multipart.MultipartFile;

/** 로컬 디스크 저장소. 운영에서 S3로 바꿀 때는 이 인터페이스의 다른 구현을 둔다. */
@Component
public class LocalMediaStorage implements MediaStorage {

    static final long MAX_BYTES = 2L * 1024 * 1024;
    static final Set<String> EXTENSIONS = Set.of("png", "jpg", "jpeg", "webp");

    private final Path root;
    private final String baseUrl;
    private final Clock clock;

    public LocalMediaStorage(@Value("${game.media.dir}") String dir,
                             @Value("${game.public-base-url}") String baseUrl, Clock clock) {
        this.root = Paths.get(dir).toAbsolutePath().normalize();
        this.baseUrl = baseUrl.endsWith("/") ? baseUrl.substring(0, baseUrl.length() - 1) : baseUrl;
        this.clock = clock;
    }

    public Path root() {
        return root;
    }

    @Override
    public String store(MultipartFile file) {
        String ext = extension(file.getOriginalFilename());
        if (file.isEmpty() || file.getSize() > MAX_BYTES || !EXTENSIONS.contains(ext)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "MEDIA_INVALID",
                    "png·jpg·webp 이미지(2MB 이하)만 올릴 수 있어요.");
        }
        String month = YearMonth.now(clock).format(DateTimeFormatter.ofPattern("yyyyMM"));
        String name = UUID.randomUUID() + "." + ext;
        Path target = root.resolve(month).resolve(name).normalize();
        try (InputStream in = file.getInputStream()) {
            Files.createDirectories(target.getParent());
            Files.copy(in, target);
        } catch (IOException e) {
            throw new IllegalStateException("이미지 저장 실패", e);
        }
        return baseUrl + "/media/" + month + "/" + name;
    }

    private static String extension(String filename) {
        if (filename == null) {
            return "";
        }
        int dot = filename.lastIndexOf('.');
        return dot < 0 ? "" : filename.substring(dot + 1).toLowerCase(Locale.ROOT);
    }
}
