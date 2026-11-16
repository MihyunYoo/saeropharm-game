package com.saeropharm.game.console;

import org.apache.ibatis.annotations.Insert;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;
import org.apache.ibatis.annotations.Update;

/** 콘솔 전용 도감판 편집 쿼리. */
@Mapper
public interface ConsoleBoardMapper {

    @Insert("INSERT INTO board (site_id, code, name, sort_order, active) VALUES (#{siteId}, #{code}, #{name}, #{sortOrder}, FALSE)")
    void insertBoard(@Param("siteId") String siteId, @Param("code") String code, @Param("name") String name,
                     @Param("sortOrder") int sortOrder);

    @Update("UPDATE board SET name = #{name}, sort_order = #{sortOrder} WHERE id = #{id}")
    void updateBoard(@Param("id") long id, @Param("name") String name, @Param("sortOrder") int sortOrder);

    @Update("UPDATE board SET active = #{active} WHERE id = #{id}")
    void setActive(@Param("id") long id, @Param("active") boolean active);

    @Select("SELECT COUNT(*) FROM board_cell WHERE board_id = #{boardId}")
    int countCells(@Param("boardId") long boardId);

    @Update("UPDATE board_cell SET name = #{name}, rarity = #{rarity}, image_url = COALESCE(#{imageUrl}, image_url), "
            + "tint = #{tint}, info_title = #{infoTitle}, info_body = #{infoBody} WHERE board_id = #{boardId} AND pos = #{pos}")
    int updateCell(@Param("boardId") long boardId, @Param("pos") int pos, @Param("name") String name,
                   @Param("rarity") String rarity, @Param("imageUrl") String imageUrl, @Param("tint") String tint,
                   @Param("infoTitle") String infoTitle, @Param("infoBody") String infoBody);

    @Insert("INSERT INTO board_cell (board_id, pos, name, rarity, image_url, tint, info_title, info_body) "
            + "VALUES (#{boardId}, #{pos}, #{name}, #{rarity}, #{imageUrl}, #{tint}, #{infoTitle}, #{infoBody})")
    void insertCell(@Param("boardId") long boardId, @Param("pos") int pos, @Param("name") String name,
                    @Param("rarity") String rarity, @Param("imageUrl") String imageUrl, @Param("tint") String tint,
                    @Param("infoTitle") String infoTitle, @Param("infoBody") String infoBody);
}
