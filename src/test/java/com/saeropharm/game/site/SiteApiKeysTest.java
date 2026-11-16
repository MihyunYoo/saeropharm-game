package com.saeropharm.game.site;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

class SiteApiKeysTest {

    @Test
    void generate_startsWithSkAndIsUnique() {
        String a = SiteApiKeys.generate();
        String b = SiteApiKeys.generate();
        assertThat(a).startsWith("sk_").hasSizeGreaterThanOrEqualTo(46);
        assertThat(a).isNotEqualTo(b);
    }

    @Test
    void hash_isSha256Hex() {
        assertThat(SiteApiKeys.hash("abc"))
                .isEqualTo("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
    }
}
