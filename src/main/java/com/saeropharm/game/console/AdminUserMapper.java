package com.saeropharm.game.console;

import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;

@Mapper
public interface AdminUserMapper {

    @Select("SELECT username, password_hash, site_id, active FROM admin_user WHERE username = #{username}")
    AdminPrincipal findByUsername(@Param("username") String username);
}
