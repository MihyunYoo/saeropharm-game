package com.saeropharm.game.common;

import com.saeropharm.game.console.LocalMediaStorage;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.servlet.config.annotation.ResourceHandlerRegistry;
import org.springframework.web.servlet.config.annotation.ViewControllerRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

/** 업로드한 이미지를 /media/** 로 공개한다. */
@Configuration
public class MediaWebConfig implements WebMvcConfigurer {

    private final LocalMediaStorage storage;

    public MediaWebConfig(LocalMediaStorage storage) {
        this.storage = storage;
    }

    /** 게임 화면 진입 주소. SDK가 여는 iframe 주소는 /play/#token=... */
    @Override
    public void addViewControllers(ViewControllerRegistry registry) {
        registry.addViewController("/play/").setViewName("forward:/play/index.html");
        registry.addRedirectViewController("/play", "/play/");
    }

    @Override
    public void addResourceHandlers(ResourceHandlerRegistry registry) {
        registry.addResourceHandler("/media/**")
                .addResourceLocations(storage.root().toUri().toString() + "/", "classpath:/static/media/");
    }
}
