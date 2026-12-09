package com.saeropharm.game.console;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;

@SpringBootTest
@ActiveProfiles("test")
@Transactional
class AdminBootstrapTest {

    @Autowired
    JdbcTemplate jdbc;

    @Autowired
    PasswordEncoder encoder;

    @Autowired
    AdminUserMapper admins;

    AdminBootstrap boot(String user, String pass) {
        return new AdminBootstrap(jdbc, encoder, user, pass);
    }

    @Test
    void 환경변수가_없으면_아무것도_안한다() {
        assertThat(boot("", "").createIfMissing()).isFalse();
    }

    @Test
    void 없는_아이디면_전체관리자로_한번만_만든다() {
        assertThat(boot("ops-admin", "a-long-secret-123").createIfMissing()).isTrue();
        AdminPrincipal p = admins.findByUsername("ops-admin");
        assertThat(p).isNotNull();
        assertThat(p.isSuper()).isTrue();
        assertThat(encoder.matches("a-long-secret-123", p.getPassword())).isTrue();
        assertThat(p.getPassword()).doesNotContain("a-long-secret-123");
    }

    @Test
    void 이미_있으면_비밀번호를_되돌리지_않는다() {
        boot("ops-admin", "a-long-secret-123").createIfMissing();
        assertThat(boot("ops-admin", "another-secret-456").createIfMissing()).isFalse();
        assertThat(encoder.matches("a-long-secret-123", admins.findByUsername("ops-admin").getPassword())).isTrue();
    }

    @Test
    void 잘못된_설정이면_서버가_켜지지_않게_막는다() {
        assertThatThrownBy(() -> boot("ops-admin", "").createIfMissing()).isInstanceOf(IllegalStateException.class);
        assertThatThrownBy(() -> boot("", "a-long-secret-123").createIfMissing()).isInstanceOf(IllegalStateException.class);
        assertThatThrownBy(() -> boot("ops-admin", "short").createIfMissing()).isInstanceOf(IllegalStateException.class);
        assertThatThrownBy(() -> boot("bad name!", "a-long-secret-123").createIfMissing()).isInstanceOf(IllegalStateException.class);
    }
}
