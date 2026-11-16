package com.saeropharm.game.common;

import com.saeropharm.game.console.LocalMediaStorage;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.servlet.config.annotation.ResourceHandlerRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

/** 업로드한 이미지를 /media/** 로 공개한다. */
@Configuration
public class MediaWebConfig implements WebMvcConfigurer {

    private final LocalMediaStorage storage;

    public MediaWebConfig(LocalMediaStorage storage) {
        this.storage = storage;
    }

    @Override
    public void addResourceHandlers(ResourceHandlerRegistry registry) {
        registry.addResourceHandler("/media/**")
                .addResourceLocations(storage.root().toUri().toString() + "/", "classpath:/static/media/");
    }
}
