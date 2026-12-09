package com.saeropharm.game.console;

import java.util.regex.Pattern;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

/**
 * 운영 첫 관리자 만들기. GAME_ADMIN_USERNAME·GAME_ADMIN_PASSWORD가 둘 다 있으면,
 * 그 아이디가 아직 없을 때만 전체 관리자(site_id 없음)로 한 번 만든다.
 * 이미 있으면 아무것도 바꾸지 않는다(환경변수가 남아 있어도 콘솔에서 바꾼 비밀번호를 되돌리지 않는다).
 * 비밀번호는 로그에 남기지 않고, 만든 뒤에는 환경변수에서 지우는 것을 권한다.
 */
@Component
public class AdminBootstrap implements ApplicationRunner {

    static final int MIN_PASSWORD = 12;
    private static final Pattern USERNAME = Pattern.compile("[A-Za-z0-9._-]{3,40}");
    private static final Logger log = LoggerFactory.getLogger(AdminBootstrap.class);

    private final JdbcTemplate jdbc;
    private final PasswordEncoder encoder;
    private final String username;
    private final String password;

    public AdminBootstrap(JdbcTemplate jdbc, PasswordEncoder encoder,
                          @Value("${game.admin.username:}") String username,
                          @Value("${game.admin.password:}") String password) {
        this.jdbc = jdbc;
        this.encoder = encoder;
        this.username = username == null ? "" : username.trim();
        this.password = password == null ? "" : password;
    }

    @Override
    public void run(ApplicationArguments args) {
        createIfMissing();
    }

    /** @return 새로 만들었으면 true */
    boolean createIfMissing() {
        if (username.isEmpty() && password.isEmpty()) {
            return false;
        }
        if (username.isEmpty() || password.isEmpty()) {
            throw new IllegalStateException("GAME_ADMIN_USERNAME과 GAME_ADMIN_PASSWORD는 함께 넣어야 합니다.");
        }
        if (!USERNAME.matcher(username).matches()) {
            throw new IllegalStateException("GAME_ADMIN_USERNAME은 영문·숫자·._- 3~40자여야 합니다.");
        }
        if (password.length() < MIN_PASSWORD || password.isBlank()) {
            throw new IllegalStateException("GAME_ADMIN_PASSWORD는 " + MIN_PASSWORD + "자 이상이어야 합니다.");
        }
        Integer exists = jdbc.queryForObject(
                "SELECT COUNT(*) FROM admin_user WHERE username = ?", Integer.class, username);
        if (exists != null && exists > 0) {
            log.info("첫 관리자 '{}'는 이미 있어 바꾸지 않았습니다. 환경변수 GAME_ADMIN_*는 지워도 됩니다.", username);
            return false;
        }
        try {
            jdbc.update("INSERT INTO admin_user (username, password_hash, site_id, active) VALUES (?, ?, NULL, TRUE)",
                    username, encoder.encode(password));
        } catch (org.springframework.dao.DuplicateKeyException e) {
            // 서버 여러 대가 동시에 켜질 때 다른 서버가 먼저 만든 경우
            return false;
        }
        log.warn("첫 관리자 '{}'를 만들었습니다. 이제 환경변수 GAME_ADMIN_PASSWORD를 지우세요.", username);
        return true;
    }
}
