package com.saeropharm.game.console;

import org.springframework.web.multipart.MultipartFile;

/** 콘솔에서 올린 이미지(캐릭터·칸·광고 소재) 저장소. 공개 URL을 돌려준다. */
public interface MediaStorage {

    String store(MultipartFile file);
}
