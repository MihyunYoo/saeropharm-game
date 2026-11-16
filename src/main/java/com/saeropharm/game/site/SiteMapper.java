package com.saeropharm.game.site;

import java.util.List;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

@Mapper
public interface SiteMapper {

    Site findByApiKeyHash(@Param("hash") String hash);

    Site findById(@Param("id") String id);

    List<Site> findAll();

    void insert(Site site);

    void updateApiKeyHash(@Param("id") String id, @Param("hash") String hash);
}
