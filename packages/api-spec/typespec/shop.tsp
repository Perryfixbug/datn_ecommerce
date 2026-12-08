import "@typespec/http";
import "@typespec/openapi";
import "@typespec/openapi3";
import "./common/health.tsp";
import "./common/conventions.tsp";
import "./buyer-account.tsp";
import "./seller-account.tsp";
import "./seller-products.tsp";
import "./seller-catalog.tsp";
import "./shop-catalog.tsp";
import "./shop-cart.tsp";
import "./shop-checkout.tsp";
import "./shop-orders.tsp";
import "./shop-reviews.tsp";
import "./shop-messaging.tsp";
import "./shop-notifications.tsp";
import "./shop-support.tsp";
import "./shop-wallet.tsp";
import "./seller-orders.tsp";
import "./seller-reviews.tsp";
import "./seller-messaging.tsp";
import "./seller-notifications.tsp";
import "./seller-support.tsp";
import "./seller-vouchers.tsp";
import "./seller-wallet.tsp";
import "./seller-analytics.tsp";
import "./seller-short-videos.tsp";
import "./seller-livestreams.tsp";
import "./shop-livestreams.tsp";
import "./shop-short-videos.tsp";
import "./shop-chatbot.tsp";
import "./media-hooks.tsp";
import "./shop-uploads.tsp";
using TypeSpec.Http;
using TypeSpec.OpenAPI;

@service(#{ title: "Furniture shop API" })
@info(#{ version: "0.0.0" })
namespace Furniture.Shop;

@tag("health")
op getHealth is Common.getHealth;

@route("/api/v1/common/conventions")
@get
op getCommonConventions(): {
  tokens: Common.TokenPair;
  permission: Common.Permission;
  list: Common.ListResponse<string>;
  error: Common.ErrorResponse;
};
@route("/api/v1/auth/login")
@post
op login(@body body: Common.LoginRequest): Common.LoginResponse;

@route("/api/v1/auth/refresh")
@post
op refresh(@body body: Common.RefreshRequest): Common.LoginResponse;

@route("/api/v1/auth/logout")
@post
op logout(@body body: Common.LogoutRequest): {
  success: boolean;
};

@route("/api/v1/auth/me")
@get
op me(): Common.AuthUser;
