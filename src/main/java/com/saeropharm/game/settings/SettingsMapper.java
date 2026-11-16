package com.saeropharm.game.settings;

import java.util.List;
import java.util.Map;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

@Mapper
public interface SettingsMapper {

    List<Map<String, Object>> findAll(@Param("siteId") String siteId);

    String findValue(@Param("siteId") String siteId, @Param("key") String key);

    void insert(@Param("siteId") String siteId, @Param("key") String key, @Param("value") String value);

    void update(@Param("siteId") String siteId, @Param("key") String key, @Param("value") String value);

    void insertAudit(@Param("siteId") String siteId, @Param("key") String key, @Param("oldValue") String oldValue,
                     @Param("newValue") String newValue, @Param("changedBy") String changedBy);

    List<Map<String, Object>> recentAudit(@Param("siteId") String siteId, @Param("limit") int limit);
}
